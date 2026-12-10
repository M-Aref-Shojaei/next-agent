import { compact } from 'es-toolkit'
import * as v from 'valibot'

import { errorMessage, isAbortError } from '@open-pencil/std/errors'
import { randomHex } from '@open-pencil/std/random'

import {
  OpenDesignError,
  mainHTMLFile,
  type OpenDesignClient,
  type OpenDesignErrorCode,
  type RunStatus
} from './client'
import {
  CRITIQUE_FILE,
  critiqueMessage,
  directionMessage,
  parseCritique,
  posturesFor,
  type CritiqueScores,
  type Posture
} from './prompts'
import type { ServerSentEvent } from './sse'

/**
 * Several directions for one brief, each its own Open Design project and run, all at once. A
 * direction that fails or is cancelled leaves the others running; scoring a finished direction
 * runs after its card shows the page and never holds it back.
 */

export type DirectionPhase = 'starting' | 'running' | 'finishing' | 'done' | 'failed' | 'canceled'

export type DirectionErrorCode = OpenDesignErrorCode | 'run-failed' | 'no-html' | 'unknown'

export type CritiqueState =
  | { state: 'off' }
  | { state: 'scoring' }
  | { state: 'scored'; scores: CritiqueScores }
  | { state: 'not-scored' }

export interface LintSummary {
  /** Findings Open Design ranks P0: the page regresses to AI-slop tropes. */
  blocking: number
  total: number
}

export interface DirectionState {
  posture: Posture
  projectId: string | null
  runId: string | null
  phase: DirectionPhase
  /** Events the run's stream sent, as a sign of progress; their content is not kept. */
  events: number
  html: string | null
  fileName: string | null
  error: { code: DirectionErrorCode; detail: string } | null
  lint: LintSummary | null
  critique: CritiqueState
  startedAt: number
  finishedAt: number | null
}

export interface DirectionsRequest {
  brief: string
  count: number
  agentId: string
  /** The selected design system's `DESIGN.md`, sent with every direction. */
  designMd: string | null
  /** Score each finished direction with a short follow-up run. */
  critique: boolean
}

export interface DirectionsSession {
  readonly directions: readonly DirectionState[]
  /** Stops one direction: its stream, its waits, and its runs on the daemon. */
  cancel(index: number): Promise<void>
  cancelAll(): Promise<void>
  /** Settles once every direction is done, failed, or cancelled, scoring included. */
  readonly settled: Promise<void>
}

const SUCCESS: RunStatus = 'succeeded'
/** How much of the agent's last words a failed card keeps, to say why it made no page. */
const AGENT_NOTE_CHARS = 400

const agentTextSchema = v.object({ type: v.literal('text_delta'), delta: v.string() })

/** The text an `agent` event adds to the agent's answer, if it is one that does. */
function agentText(event: ServerSentEvent): string | null {
  if (event.event !== 'agent') return null
  const parsed = v.safeParse(v.pipe(v.string(), v.parseJson(), agentTextSchema), event.data)
  return parsed.success ? parsed.output.delta : null
}

function failure(error: unknown): DirectionState['error'] {
  if (error instanceof OpenDesignError) return { code: error.code, detail: error.message }
  return { code: 'unknown', detail: errorMessage(error) }
}

class DirectionFailureError extends Error {
  constructor(
    readonly code: DirectionErrorCode,
    message: string
  ) {
    super(message)
    this.name = 'DirectionFailureError'
  }
}

export function startDirections(
  client: OpenDesignClient,
  request: DirectionsRequest,
  onChange: (index: number, state: DirectionState) => void,
  now: () => number = Date.now
): DirectionsSession {
  const directions: DirectionState[] = posturesFor(request.count).map((posture) => ({
    posture,
    projectId: null,
    runId: null,
    phase: 'starting',
    events: 0,
    html: null,
    fileName: null,
    error: null,
    lint: null,
    critique: { state: request.critique ? 'scoring' : 'off' },
    startedAt: now(),
    finishedAt: null
  }))
  const controllers = directions.map(() => new AbortController())
  /** The end of what each direction's agent said, kept in memory only, never logged. */
  const notes = directions.map(() => '')

  function update(index: number, patch: Partial<DirectionState>) {
    const next = { ...directions[index], ...patch }
    directions[index] = next
    onChange(index, next)
  }

  /**
   * Runs one turn in the project and waits until the daemon has nothing queued for it. The
   * design turn shows its progress on the card; the scoring turn runs quietly.
   */
  async function turn(
    index: number,
    projectId: string,
    message: string,
    signal: AbortSignal,
    shown: boolean
  ) {
    const runId = await client.startRun({ projectId, agentId: request.agentId, message, signal })
    if (shown) update(index, { runId })
    await client.followRun(runId, {
      signal,
      onEvent: shown
        ? (event) => {
            const text = agentText(event)
            if (text) notes[index] = (notes[index] + text).slice(-AGENT_NOTE_CHARS)
            update(index, { events: directions[index].events + 1 })
          }
        : undefined
    })
    if (shown) update(index, { phase: 'finishing' })
    return client.waitForIdle(projectId, { signal })
  }

  async function score(index: number, projectId: string, signal: AbortSignal) {
    try {
      await turn(index, projectId, critiqueMessage(), signal, false)
      const scores = parseCritique(await client.readFile(projectId, CRITIQUE_FILE, signal))
      update(index, { critique: scores ? { state: 'scored', scores } : { state: 'not-scored' } })
    } catch {
      update(index, { critique: { state: 'not-scored' } })
    }
  }

  async function lint(index: number, html: string, signal: AbortSignal) {
    try {
      const findings = await client.lint(html, signal)
      update(index, {
        lint: {
          blocking: findings.filter((finding) => finding.severity === 'P0').length,
          total: findings.length
        }
      })
    } catch (error) {
      // The linter is a hint; a card without it is still complete. The message names no content.
      console.warn('Open Design lint failed:', errorMessage(error))
    }
  }

  async function run(index: number): Promise<void> {
    const { signal } = controllers[index]
    const { posture } = directions[index]
    const projectId = `direction-${posture}-${randomHex(6)}`
    try {
      update(index, { projectId })
      await client.createProject(projectId, `Direction: ${posture}`, signal)
      update(index, { phase: 'running' })
      const message = directionMessage(request.brief, posture, request.designMd)
      const runs = await turn(index, projectId, message, signal, true)
      if (!runs.some((r) => r.status === SUCCESS)) {
        const last = runs.at(-1)
        throw new DirectionFailureError('run-failed', last?.error ?? (notes[index] || 'failed'))
      }
      const file = mainHTMLFile(await client.listFiles(projectId, signal))
      // The agent's own words say why, such as a question it asked or a runtime that is paused.
      if (!file) throw new DirectionFailureError('no-html', notes[index] || 'No HTML page')
      const fileName = file.path ?? file.name
      const html = await client.readFile(projectId, fileName, signal)
      update(index, { phase: 'done', html, fileName, finishedAt: now() })
    } catch (error) {
      if (signal.aborted || isAbortError(error)) {
        // A run the daemon created as the cancel landed was not listed then; look once more.
        await cancelActive(projectId)
        update(index, { phase: 'canceled', critique: { state: 'off' }, finishedAt: now() })
      } else {
        update(index, {
          phase: 'failed',
          error:
            error instanceof DirectionFailureError
              ? { code: error.code, detail: error.message }
              : failure(error),
          critique: { state: 'off' },
          finishedAt: now()
        })
      }
      return
    }
    const html = directions[index].html ?? ''
    await Promise.all([
      lint(index, html, signal),
      request.critique ? score(index, projectId, signal) : Promise.resolve()
    ])
  }

  /** Runs this session asked the daemon to cancel, each once. */
  const cancelled = new Set<string>()

  /** Cancels the project's runs that are still queued or running on the daemon. */
  async function cancelActive(projectId: string) {
    try {
      const ids = compact(
        (await client.listRuns(projectId))
          .filter((r) => r.status === 'queued' || r.status === 'running')
          .map((r) => r.id)
      ).filter((id) => !cancelled.has(id))
      for (const id of ids) cancelled.add(id)
      await Promise.allSettled(ids.map((id) => client.cancelRun(id)))
    } catch (error) {
      // The daemon is gone, so nothing is left running there.
      console.warn('Open Design cancel failed:', errorMessage(error))
    }
  }

  async function cancel(index: number) {
    const controller = controllers[index]
    const { projectId } = directions[index]
    if (controller.signal.aborted) return
    controller.abort()
    if (projectId) await cancelActive(projectId)
  }

  const settled = Promise.allSettled(directions.map((_, index) => run(index))).then(() => undefined)

  return {
    directions,
    cancel,
    cancelAll: async () => {
      await Promise.all(directions.map((_, index) => cancel(index)))
    },
    settled
  }
}
