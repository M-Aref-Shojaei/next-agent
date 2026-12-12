import * as v from 'valibot'

import { isAbortError } from '@open-pencil/std/errors'
import {
  DEADLINE_MS,
  MINUTE_MS,
  SECOND_MS,
  anySignal,
  isDeadline,
  sleep
} from '@open-pencil/std/timing'

import type { FetchFunction } from '@/app/http/types'

import { createSSEParser, type ServerSentEvent } from './sse'

/**
 * A client for the Open Design daemon's HTTP API (`vendor/open-design`, Apache-2.0), the routes
 * `tools/dev/open-design/src/smoke.ts` proved: projects, runs and their event stream, project files,
 * cancel, and the artifact linter. Nothing here logs; prompts and designs stay in memory.
 */

/** Where the daemon listens and its API token, which loopback calls carry though it needs none. */
export interface OpenDesignConnection {
  url: string
  token: string
}

export type OpenDesignErrorCode =
  /** No answer: the daemon is not running or the connection broke. */
  | 'unreachable'
  /** The daemon answered with an error status; `apiCode` holds its code. */
  | 'http'
  /** A request or a wait ran past its deadline. */
  | 'timeout'
  /** An answer did not have the shape the routes document. */
  | 'invalid-response'
  /** The run's event stream kept closing before the run ended. */
  | 'stream-lost'

export class OpenDesignError extends Error {
  constructor(
    readonly code: OpenDesignErrorCode,
    message: string,
    readonly status?: number,
    readonly apiCode?: string
  ) {
    super(message)
    this.name = 'OpenDesignError'
  }
}

const RUN_STATUSES = ['queued', 'running', 'succeeded', 'failed', 'canceled'] as const
export type RunStatus = (typeof RUN_STATUSES)[number]
const ACTIVE_STATUSES: ReadonlySet<RunStatus> = new Set(['queued', 'running'])

const agentSchema = v.object({
  id: v.string(),
  name: v.string(),
  available: v.boolean()
})
const agentsSchema = v.object({ agents: v.array(agentSchema) })
const runCreatedSchema = v.object({ runId: v.string() })
const runSchema = v.object({
  id: v.optional(v.string()),
  status: v.picklist(RUN_STATUSES),
  error: v.nullish(v.string()),
  errorCode: v.nullish(v.string())
})
const runsSchema = v.union([
  v.object({ runs: v.array(runSchema) }),
  v.pipe(
    v.array(runSchema),
    v.transform((runs) => ({ runs }))
  )
])
const fileSchema = v.object({
  name: v.string(),
  path: v.optional(v.string()),
  type: v.optional(v.string()),
  size: v.optional(v.number()),
  mtime: v.optional(v.number())
})
const filesSchema = v.object({ files: v.array(fileSchema) })
const lintSchema = v.object({
  findings: v.array(
    v.object({
      severity: v.string(),
      id: v.optional(v.string()),
      title: v.optional(v.string())
    })
  )
})
const apiErrorSchema = v.object({
  error: v.union([v.string(), v.object({ code: v.string(), message: v.optional(v.string()) })])
})
const endSchema = v.object({ status: v.optional(v.picklist(RUN_STATUSES)) })

export type OpenDesignAgent = v.InferOutput<typeof agentSchema>
export type OpenDesignRun = v.InferOutput<typeof runSchema>
export type OpenDesignFile = v.InferOutput<typeof fileSchema>
export type LintFinding = v.InferOutput<typeof lintSchema>['findings'][number]

/** The daemon answers `RUN_IN_PROGRESS` for a moment after a turn's stream ends. */
const BUSY_RETRY_MS = 2 * SECOND_MS
const BUSY_ATTEMPTS = 60
/** How often `waitForIdle` asks for the project's runs. */
const IDLE_POLL_MS = 3 * SECOND_MS
/** A local model takes minutes for one design; the daemon may queue a build turn after it. */
export const RUN_TIMEOUT_MS = 30 * MINUTE_MS
/** Connections in a row that may close without an event before the run's status decides. */
const STREAM_RECONNECTS = 5
/** Open Design's hosted runtime, which needs an account the app does not set up. */
export const HOSTED_AGENT_ID = 'amr'
const STREAM_RECONNECT_MS = SECOND_MS

export interface OpenDesignClientOptions {
  /** The desktop app passes its native fetch, which the daemon's CORS rules do not apply to. */
  fetch?: FetchFunction
  /** Delays between polls and retries, shorter in tests. */
  pollMs?: number
  retryMs?: number
  reconnectMs?: number
}

export interface StartRunInput {
  projectId: string
  agentId: string
  message: string
  conversationId?: string
  /** An Open Design skill the run follows (`skillId` of the runs route), such as `web-prototype`. */
  skillId?: string
  signal?: AbortSignal
}

export interface FollowRunOptions {
  signal?: AbortSignal
  onEvent?: (event: ServerSentEvent) => void
}

function parseJSON<T>(schema: v.GenericSchema<unknown, T>, text: string, what: string): T {
  const parsed = v.safeParse(v.pipe(v.string(), v.parseJson(), schema), text)
  if (!parsed.success) throw new OpenDesignError('invalid-response', `Unexpected answer to ${what}`)
  return parsed.output
}

function apiError(status: number, text: string, what: string): OpenDesignError {
  const parsed = v.safeParse(v.pipe(v.string(), v.parseJson(), apiErrorSchema), text)
  const error = parsed.success ? parsed.output.error : undefined
  const code = typeof error === 'object' ? error.code : undefined
  const message = typeof error === 'object' ? (error.message ?? error.code) : error
  return new OpenDesignError('http', `${what}: ${status} ${message ?? ''}`.trim(), status, code)
}

export function createOpenDesignClient(
  connection: OpenDesignConnection,
  options: OpenDesignClientOptions = {}
) {
  const fetchImpl = options.fetch ?? globalThis.fetch.bind(globalThis)
  const base = connection.url.replace(/\/+$/, '')
  const pollMs = options.pollMs ?? IDLE_POLL_MS
  const retryMs = options.retryMs ?? BUSY_RETRY_MS
  const reconnectMs = options.reconnectMs ?? STREAM_RECONNECT_MS

  async function send(
    path: string,
    init: RequestInit & { signal?: AbortSignal; deadline?: number | null } = {}
  ): Promise<Response> {
    const { deadline = DEADLINE_MS.request, signal, ...rest } = init
    const headers = new Headers(rest.headers)
    if (connection.token) headers.set('authorization', `Bearer ${connection.token}`)
    if (rest.body !== undefined) headers.set('content-type', 'application/json')
    const bounded = deadline === null ? signal : anySignal([signal, AbortSignal.timeout(deadline)])
    try {
      return await fetchImpl(`${base}${path}`, { ...rest, headers, signal: bounded })
    } catch (error) {
      if (signal?.aborted) throw error
      if (isDeadline(error) || (bounded?.aborted && isAbortError(error)))
        throw new OpenDesignError('timeout', `${path} took too long`)
      throw new OpenDesignError('unreachable', 'The Open Design server is not reachable')
    }
  }

  async function call<T>(
    schema: v.GenericSchema<unknown, T>,
    path: string,
    init: RequestInit & { signal?: AbortSignal; deadline?: number | null } = {}
  ): Promise<T> {
    const response = await send(path, init)
    const text = await response.text()
    if (!response.ok) throw apiError(response.status, text, path)
    return parseJSON(schema, text, path)
  }

  const json = (body: unknown) => ({ method: 'POST', body: JSON.stringify(body) })

  async function listAgents(signal?: AbortSignal): Promise<OpenDesignAgent[]> {
    // Probing every agent CLI takes a few seconds.
    return (await call(agentsSchema, '/api/agents', { signal, deadline: DEADLINE_MS.slowRequest }))
      .agents
  }

  async function createProject(id: string, name: string, signal?: AbortSignal): Promise<void> {
    await call(v.unknown(), '/api/projects', { ...json({ id, name }), signal })
  }

  /**
   * Starts a run and returns its id, waiting out `RUN_IN_PROGRESS` from the turn before. The
   * hosted agent is refused here, not only left out of the pickers, since it sends the brief off
   * this machine to an account the app does not set up.
   */
  async function startRun(input: StartRunInput): Promise<string> {
    if (input.agentId === HOSTED_AGENT_ID)
      throw new Error(`The hosted ${HOSTED_AGENT_ID} agent is not used by this app`)
    const body: Record<string, string> = {
      projectId: input.projectId,
      agentId: input.agentId,
      message: input.message,
      clientRequestId: crypto.randomUUID()
    }
    if (input.conversationId) body.conversationId = input.conversationId
    if (input.skillId) body.skillId = input.skillId
    for (let attempt = 0; ; attempt++) {
      try {
        const created = await call(runCreatedSchema, '/api/runs', {
          ...json(body),
          signal: input.signal,
          deadline: DEADLINE_MS.slowRequest
        })
        return created.runId
      } catch (error) {
        const busy = error instanceof OpenDesignError && error.apiCode === 'RUN_IN_PROGRESS'
        if (!busy || attempt >= BUSY_ATTEMPTS) throw error
        await sleep(retryMs, input.signal)
      }
    }
  }

  async function runStatus(runId: string, signal?: AbortSignal): Promise<OpenDesignRun> {
    return call(runSchema, `/api/runs/${encodeURIComponent(runId)}`, { signal })
  }

  /**
   * Reads one connection of a run's event stream: the run's status once its `end` event comes,
   * or null when the connection closes or breaks first, and how many events it delivered.
   */
  async function readEvents(
    runId: string,
    response: Response,
    parser: ReturnType<typeof createSSEParser>,
    follow: FollowRunOptions
  ): Promise<{ status: RunStatus | null; delivered: number }> {
    let delivered = 0
    const reader = response.body?.getReader()
    if (!reader) return { status: null, delivered }
    const decoder = new TextDecoder()
    try {
      for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
        for (const event of parser.push(decoder.decode(chunk.value, { stream: true }))) {
          delivered += 1
          follow.onEvent?.(event)
          if (event.event !== 'end') continue
          await reader.cancel().catch(() => undefined)
          const end = v.safeParse(v.pipe(v.string(), v.parseJson(), endSchema), event.data)
          const status =
            (end.success ? end.output.status : undefined) ??
            (await runStatus(runId, follow.signal)).status
          return { status, delivered }
        }
      }
    } catch (error) {
      // A broken connection is reopened by the caller; the caller's abort is not.
      if (follow.signal?.aborted) throw error
    }
    return { status: null, delivered }
  }

  /**
   * Follows a run's event stream until its `end` event and returns how it ended. A stream that
   * closes early is reopened from the last event id it gave, as `Last-Event-ID`; after a few
   * connections in a row that brought no event, the run's status decides. A connection that
   * brought events starts the count again, so a long run whose stream drops now and then is
   * followed to its end, up to `RUN_TIMEOUT_MS`.
   */
  async function followRun(runId: string, follow: FollowRunOptions = {}): Promise<RunStatus> {
    const parser = createSSEParser()
    // However the connections go, following ends with the run's own time limit.
    const until = Date.now() + RUN_TIMEOUT_MS
    for (
      let empty = 0, first = true;
      empty <= STREAM_RECONNECTS && Date.now() < until;
      first = false
    ) {
      if (!first) {
        await sleep(reconnectMs, follow.signal)
        parser.reset()
      }
      const headers: Record<string, string> = { accept: 'text/event-stream' }
      if (parser.lastEventId) headers['last-event-id'] = parser.lastEventId
      let response: Response
      try {
        response = await send(`/api/runs/${encodeURIComponent(runId)}/events`, {
          headers,
          signal: follow.signal,
          deadline: null
        })
      } catch (error) {
        if (follow.signal?.aborted || !(error instanceof OpenDesignError)) throw error
        empty += 1
        continue
      }
      if (!response.ok) throw apiError(response.status, await response.text(), 'run events')
      const { status, delivered } = await readEvents(runId, response, parser, follow)
      if (status) return status
      empty = delivered > 0 ? 0 : empty + 1
    }
    const status = (await runStatus(runId, follow.signal)).status
    if (ACTIVE_STATUSES.has(status))
      throw new OpenDesignError('stream-lost', 'The run’s event stream kept closing')
    return status
  }

  async function listRuns(projectId: string, signal?: AbortSignal): Promise<OpenDesignRun[]> {
    return (
      await call(runsSchema, `/api/runs?projectId=${encodeURIComponent(projectId)}`, { signal })
    ).runs
  }

  /**
   * Waits until no run of the project is queued or running, since Open Design may queue a build
   * turn of its own after the first, and returns the project's runs.
   */
  async function waitForIdle(
    projectId: string,
    wait: { signal?: AbortSignal; timeoutMs?: number } = {}
  ): Promise<OpenDesignRun[]> {
    const deadline = Date.now() + (wait.timeoutMs ?? RUN_TIMEOUT_MS)
    for (;;) {
      const runs = await listRuns(projectId, wait.signal)
      if (!runs.some((run) => ACTIVE_STATUSES.has(run.status))) return runs
      if (Date.now() >= deadline)
        throw new OpenDesignError('timeout', 'The design did not finish in time')
      await sleep(pollMs, wait.signal)
    }
  }

  async function cancelRun(runId: string): Promise<void> {
    await call(v.unknown(), `/api/runs/${encodeURIComponent(runId)}/cancel`, json({}))
  }

  async function listFiles(projectId: string, signal?: AbortSignal): Promise<OpenDesignFile[]> {
    return (
      await call(filesSchema, `/api/projects/${encodeURIComponent(projectId)}/files`, { signal })
    ).files
  }

  async function readFile(projectId: string, name: string, signal?: AbortSignal): Promise<string> {
    const path = name.split('/').map(encodeURIComponent).join('/')
    const response = await send(`/api/projects/${encodeURIComponent(projectId)}/files/${path}`, {
      signal,
      deadline: DEADLINE_MS.transfer
    })
    const text = await response.text()
    if (!response.ok) throw apiError(response.status, text, 'project file')
    return text
  }

  /** Open Design's anti-slop linter over an artifact (`apps/daemon/src/lint-artifact.ts`). */
  async function lint(html: string, signal?: AbortSignal): Promise<LintFinding[]> {
    return (await call(lintSchema, '/api/artifacts/lint', { ...json({ html }), signal })).findings
  }

  return {
    /** The server this client calls. */
    connection,
    listAgents,
    createProject,
    startRun,
    runStatus,
    followRun,
    listRuns,
    waitForIdle,
    cancelRun,
    listFiles,
    readFile,
    lint
  }
}

export type OpenDesignClient = ReturnType<typeof createOpenDesignClient>

/**
 * The page a design run made: `index.html` when there is one, else the HTML file changed last.
 * Open Design's own frames under `.od-*` folders are not designs.
 */
export function mainHTMLFile(files: readonly OpenDesignFile[]): OpenDesignFile | null {
  const pages = files.filter((file) => {
    const name = file.path ?? file.name
    return (
      file.type !== 'dir' &&
      /\.html?$/i.test(name) &&
      !name.split('/').some((part) => part.startsWith('.'))
    )
  })
  const index = pages.find((file) => /(^|\/)index\.html?$/i.test(file.path ?? file.name))
  if (index) return index
  return pages.toSorted((a, b) => (b.mtime ?? 0) - (a.mtime ?? 0))[0] ?? null
}
