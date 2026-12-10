import * as v from 'valibot'

import type { OpenDesignClient, OpenDesignRun, RunStatus } from './client'
import type { ServerSentEvent } from './sse'

/**
 * One agent turn in an Open Design project, shared by what asks the agent for a page: the
 * directions panel and the prototype maker. The turn starts a run, follows its event stream, and
 * waits until the daemon has nothing queued for the project, since it may queue a build turn of
 * its own after the first.
 */

const SUCCESS: RunStatus = 'succeeded'
/** How much of the agent's last words a failed turn keeps, to say why it made no page. */
export const AGENT_NOTE_CHARS = 400

const agentTextSchema = v.object({ type: v.literal('text_delta'), delta: v.string() })

/** The text an `agent` event adds to the agent's answer, if it is one that does. */
export function agentText(event: ServerSentEvent): string | null {
  if (event.event !== 'agent') return null
  const parsed = v.safeParse(v.pipe(v.string(), v.parseJson(), agentTextSchema), event.data)
  return parsed.success ? parsed.output.delta : null
}

/** `note` with the text `event` adds, cut to its last `AGENT_NOTE_CHARS`. */
export function appendAgentNote(note: string, event: ServerSentEvent): string {
  const text = agentText(event)
  return text ? (note + text).slice(-AGENT_NOTE_CHARS) : note
}

/** A turn that ended without the file the caller asked for. */
export class RunFailureError extends Error {
  constructor(
    readonly code: 'run-failed' | 'no-html',
    message: string
  ) {
    super(message)
    this.name = 'RunFailureError'
  }
}

/** The error for a project whose runs did not succeed; null when one did. */
export function failedRuns(runs: readonly OpenDesignRun[], note: string): RunFailureError | null {
  if (runs.some((run) => run.status === SUCCESS)) return null
  return new RunFailureError('run-failed', runs.at(-1)?.error ?? (note || 'failed'))
}

export interface AgentTurn {
  projectId: string
  agentId: string
  message: string
  signal: AbortSignal
  /** An Open Design skill the run follows, such as `web-prototype`. */
  skillId?: string
  onStarted?: (runId: string) => void
  onEvent?: (event: ServerSentEvent) => void
  /** The run's stream has ended; the daemon may still queue another turn. */
  onFollowed?: () => void
}

/** Runs one turn and returns the project's runs once none is queued or running. */
export async function runAgentTurn(
  client: OpenDesignClient,
  turn: AgentTurn
): Promise<OpenDesignRun[]> {
  const { projectId, signal } = turn
  const runId = await client.startRun({
    projectId,
    agentId: turn.agentId,
    message: turn.message,
    skillId: turn.skillId,
    signal
  })
  turn.onStarted?.(runId)
  await client.followRun(runId, { signal, onEvent: turn.onEvent })
  turn.onFollowed?.()
  return client.waitForIdle(projectId, { signal })
}
