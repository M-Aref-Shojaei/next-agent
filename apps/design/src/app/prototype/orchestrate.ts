import { errorMessage, isAbortError } from '@open-pencil/std/errors'
import { randomHex } from '@open-pencil/std/random'

import {
  OpenDesignError,
  mainHTMLFile,
  type OpenDesignClient,
  type OpenDesignErrorCode,
  type OpenDesignFile
} from '@/app/directions/client'
import { RunFailureError, appendAgentNote, failedRuns, runAgentTurn } from '@/app/directions/turn'

import { MAX_FILES, MAX_FILE_BYTES, isPrototypeTextFile, safeFileName } from './archive'
import { htmlTitle } from './bundle'
import { PROTOTYPE_SKILL, prototypeMessage } from './prompts'
import { restoreImages, type ScreenSeed } from './screens'
import type { Prototype, PrototypeFile, PrototypePlatform } from './types'

/**
 * One prototype for one brief: an Open Design project and a run that asks the agent for several
 * linked pages, then the files it wrote read back into a `Prototype`. Nothing is logged; the
 * brief and the pages stay in memory.
 */

export type PrototypePhase = 'starting' | 'running' | 'finishing' | 'done' | 'failed' | 'canceled'
export type PrototypeErrorCode = OpenDesignErrorCode | 'run-failed' | 'no-html' | 'unknown'

export interface PrototypeRun {
  phase: PrototypePhase
  projectId: string | null
  /** Events the run's stream sent, as a sign of progress; their content is not kept. */
  events: number
  prototype: Prototype | null
  error: { code: PrototypeErrorCode; detail: string } | null
  startedAt: number
  finishedAt: number | null
}

export interface PrototypeRequest {
  brief: string
  platform: PrototypePlatform
  agentId: string
  /** The selected design system's `DESIGN.md`. */
  designMd: string | null
  /** A direction's page the screens take their look from. */
  seedHtml: string | null
  /** The canvas's own screens to link, and the images their pages name. */
  screens?: ScreenSeed | null
}

export interface PrototypeSession {
  readonly state: PrototypeRun
  cancel(): Promise<void>
  /** Settles once the run is done, failed, or cancelled. */
  readonly settled: Promise<void>
}

const TITLE_CHARS = 60
const READ_BATCH = 6

function titleFromBrief(brief: string): string {
  const line = brief.trim().split('\n', 1)[0].trim()
  return line.length > TITLE_CHARS ? `${line.slice(0, TITLE_CHARS - 1)}…` : line || 'Prototype'
}

/** The files of the project a prototype is made of: its text files, at safe names, no more than the cap. */
function prototypeFiles(
  listed: readonly OpenDesignFile[]
): Array<{ source: string; name: string }> {
  return listed
    .filter((file) => file.type !== 'dir' && (file.size ?? 0) <= MAX_FILE_BYTES)
    .flatMap((file) => {
      const source = file.path ?? file.name
      const name = safeFileName(source)
      return name && isPrototypeTextFile(name) ? [{ source, name }] : []
    })
    .slice(0, MAX_FILES)
}

async function readFiles(
  client: OpenDesignClient,
  projectId: string,
  wanted: ReadonlyArray<{ source: string; name: string }>,
  signal: AbortSignal
): Promise<PrototypeFile[]> {
  const files: PrototypeFile[] = []
  for (let i = 0; i < wanted.length; i += READ_BATCH) {
    const batch = wanted.slice(i, i + READ_BATCH)
    const read = await Promise.all(
      batch.map(async ({ source, name }) => ({
        name,
        content: await client.readFile(projectId, source, signal)
      }))
    )
    for (const file of read) files.push(file)
  }
  return files
}

export function startPrototype(
  client: OpenDesignClient,
  request: PrototypeRequest,
  onChange: (state: PrototypeRun) => void,
  now: () => number = Date.now
): PrototypeSession {
  let state: PrototypeRun = {
    phase: 'starting',
    projectId: null,
    events: 0,
    prototype: null,
    error: null,
    startedAt: now(),
    finishedAt: null
  }
  const controller = new AbortController()
  const { signal } = controller
  /** The end of what the agent said, in memory only, to say why a run made no page. */
  let note = ''

  function update(patch: Partial<PrototypeRun>) {
    state = { ...state, ...patch }
    onChange(state)
  }

  /** Runs the project's runs the daemon has queued or started to cancel, once. */
  async function cancelActive(projectId: string) {
    try {
      const active = (await client.listRuns(projectId)).filter(
        (run) => run.status === 'queued' || run.status === 'running'
      )
      await Promise.allSettled(active.flatMap((run) => (run.id ? [client.cancelRun(run.id)] : [])))
    } catch (error) {
      // The daemon is gone, so nothing is left running there.
      console.warn('Open Design cancel failed:', errorMessage(error))
    }
  }

  async function run(): Promise<void> {
    const projectId = `prototype-${randomHex(6)}`
    try {
      update({ projectId })
      await client.createProject(projectId, `Prototype: ${titleFromBrief(request.brief)}`, signal)
      update({ phase: 'running' })
      const runs = await runAgentTurn(client, {
        projectId,
        agentId: request.agentId,
        message: prototypeMessage({ ...request, screens: request.screens?.screens ?? null }),
        skillId: PROTOTYPE_SKILL[request.platform],
        signal,
        onEvent: (event) => {
          note = appendAgentNote(note, event)
          update({ events: state.events + 1 })
        },
        onFollowed: () => update({ phase: 'finishing' })
      })
      const failed = failedRuns(runs, note)
      if (failed) throw failed
      const wanted = prototypeFiles(await client.listFiles(projectId, signal))
      const main = mainHTMLFile(wanted.map(({ source, name }) => ({ name: source, path: name })))
      // The agent's own words say why, such as a question it asked or a runtime that is paused.
      if (!main) throw new RunFailureError('no-html', note || 'No HTML page')
      const files = restoreImages(
        await readFiles(client, projectId, wanted, signal),
        request.screens?.images ?? {}
      )
      const entry = files.find((file) => file.name === main.path)
      update({
        phase: 'done',
        finishedAt: now(),
        prototype: {
          title: htmlTitle(entry?.content ?? '') ?? titleFromBrief(request.brief),
          platform: request.platform,
          entry: main.path ?? main.name,
          files
        }
      })
    } catch (error) {
      if (signal.aborted || isAbortError(error)) {
        await cancelActive(state.projectId ?? projectId)
        update({ phase: 'canceled', finishedAt: now() })
      } else {
        const known = error instanceof OpenDesignError || error instanceof RunFailureError
        update({
          phase: 'failed',
          finishedAt: now(),
          error: { code: known ? error.code : 'unknown', detail: errorMessage(error) }
        })
      }
    }
  }

  const settled = run()
  return {
    get state() {
      return state
    },
    cancel: async () => {
      if (signal.aborted) return
      controller.abort()
      if (state.projectId) await cancelActive(state.projectId)
    },
    settled
  }
}
