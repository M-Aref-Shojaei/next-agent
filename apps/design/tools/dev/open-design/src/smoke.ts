#!/usr/bin/env node
// End-to-end check: start the local Open Design daemon, create a project and a
// run through POST /api/runs, follow the SSE stream to the end and confirm the
// run produced at least one HTML artifact.
//
//   node smoke.ts [--agent <id>] [--timeout <seconds>] [--keep-data]
//
// The runtime is whatever Open Design detects on PATH (first available agent
// from GET /api/agents, skipping the hosted "amr" runtime), unless --agent is
// given. No credentials are read or passed by this script.

import { randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

import { errorMessage } from '@open-pencil/std/errors'

import { start } from './server.ts'

const args = process.argv.slice(2)
const opt = (name: string, fallback: string | undefined): string | undefined => {
  const i = args.indexOf(`--${name}`)
  return i !== -1 && args[i + 1] ? args[i + 1] : fallback
}
const timeoutMs = Number(opt('timeout', '600') ?? '600') * 1000
const RETRY_MS = 2_000
const SETTLE_POLL_MS = 3_000
const PROMPT =
  'Create a single self-contained HTML page named index.html: a small landing page ' +
  'for a coffee shop with a headline, a short paragraph and one button. Keep it under 60 lines.'

const t0 = Date.now()
const root = mkdtempSync(join(tmpdir(), 'od-smoke-'))
const srv = await start({
  dataDir: join(root, 'open-design'),
  log: (m: string) => console.error(m)
})
const auth = { authorization: `Bearer ${srv.token}`, 'content-type': 'application/json' }
interface AgentInfo {
  id: string
  available?: boolean
}
interface FileInfo {
  name?: string
  path?: string
  size?: number
}
interface RunInfo {
  runId?: string
  status: string
  errorCode?: string
  error?: string
}
const api = async <T>(path: string, init: RequestInit = {}): Promise<T> => {
  const res = await fetch(`${srv.url}${path}`, {
    ...init,
    headers: { ...auth, ...(init.headers as Record<string, string> | undefined) }
  })
  const text = await res.text()
  let body: unknown
  try {
    body = JSON.parse(text)
  } catch {
    body = text
  }
  if (!res.ok) {
    throw new Error(`${init.method ?? 'GET'} ${path} -> ${res.status} ${text.slice(0, 400)}`)
  }
  return body as T
}

let code = 1
try {
  const { agents } = await api<{ agents: AgentInfo[] }>('/api/agents')
  const available = agents.filter((a: AgentInfo) => a.available)
  console.log(
    'agents on this machine:',
    agents.map((a: AgentInfo) => `${a.id}${a.available ? '*' : ''}`).join(' '),
    '(* = available)'
  )
  const agentId = opt('agent', available.find((a) => a.id !== 'amr')?.id)
  if (!agentId) {
    console.log('RESULT: no local runtime is available; nothing to run')
    process.exitCode = 2
    throw new Error('no runtime')
  }
  console.log('runtime picked:', agentId)

  // 1. A project to hold the artifacts.
  const projectId = `smoke-${randomUUID().slice(0, 8)}`
  await api('/api/projects', {
    method: 'POST',
    body: JSON.stringify({ id: projectId, name: 'Next Agent smoke test' })
  })

  // 2. A turn = POST /api/runs (agentId, projectId, message) + SSE to the end.
  const runTurn = async (message: string, conversationId?: string) => {
    const runBody = {
      projectId,
      agentId,
      message,
      clientRequestId: randomUUID(),
      ...(conversationId ? { conversationId } : {})
    }
    // The previous turn can still be finishing up for a moment after its SSE
    // stream ends; the daemon answers 409 RUN_IN_PROGRESS until it is done.
    let created: { runId: string } | undefined
    for (let attempt = 0; ; attempt++) {
      try {
        created = await api<{ runId: string }>('/api/runs', {
          method: 'POST',
          body: JSON.stringify(runBody)
        })
        break
      } catch (err) {
        if (!errorMessage(err).includes('RUN_IN_PROGRESS') || attempt >= 60) throw err
        await delay(RETRY_MS)
      }
    }
    if (!created) throw new Error('no run was created')
    console.log('run created:', created.runId)
    const sse = await fetch(`${srv.url}/api/runs/${created.runId}/events`, {
      headers: { ...auth, accept: 'text/event-stream' },
      signal: AbortSignal.timeout(timeoutMs)
    })
    const decoder = new TextDecoder()
    let buf = ''
    const counts: Record<string, number> = {}
    if (!sse.body) throw new Error('the event stream has no body')
    for await (const chunk of sse.body) {
      buf += decoder.decode(chunk, { stream: true })
      let i
      while ((i = buf.indexOf('\n\n')) !== -1) {
        const frame = buf.slice(0, i)
        buf = buf.slice(i + 2)
        const ev = /^event: (.+)$/m.exec(frame)?.[1] ?? 'message'
        counts[ev] = (counts[ev] ?? 0) + 1
      }
    }
    console.log('sse events:', JSON.stringify(counts))
    const st = await api<RunInfo>(`/api/runs/${created.runId}`)
    console.log('run status:', st.status, st.errorCode ?? '', st.error ?? '')
    return { runId: created.runId, status: st }
  }
  const htmlFiles = async () => {
    const files = await api<FileInfo[] | { files?: FileInfo[] }>(`/api/projects/${projectId}/files`)
    const list = Array.isArray(files) ? files : (files.files ?? [])
    return list.filter(
      (f: FileInfo) =>
        /\.html?$/i.test(f.name ?? f.path ?? '') &&
        !(f.name ?? f.path ?? '').startsWith('.od-frames')
    )
  }

  // Open Design plans on the first run and queues the build run itself in the
  // same conversation, so we follow runs until none is queued or running.
  const turn = await runTurn(PROMPT)
  const settleDeadline = Date.now() + timeoutMs
  let allRuns: RunInfo[] = []
  for (;;) {
    const listed = await api<RunInfo[] | { runs?: RunInfo[] }>(`/api/runs?projectId=${projectId}`)
    allRuns = Array.isArray(listed) ? listed : (listed.runs ?? [])
    if (!allRuns.some((r: RunInfo) => ['queued', 'running'].includes(r.status))) break
    if (Date.now() > settleDeadline) throw new Error('runs did not settle before the timeout')
    await delay(SETTLE_POLL_MS)
  }
  console.log('runs:', allRuns.map((r: RunInfo) => r.status).join(', '))
  const html = await htmlFiles()
  const runId = turn.runId
  const status = {
    status: allRuns.every((r: RunInfo) => r.status === 'succeeded') ? 'succeeded' : 'failed'
  }

  // 4. Result.
  const pkg = await api<{ artifacts: unknown[] }>(`/api/runs/${runId}/result-package`)
  console.log('manifest artifacts:', pkg.artifacts.length, '| html files:', html.length)
  for (const f of html) console.log('  html:', f.name ?? f.path, f.size ?? '')
  const seconds = ((Date.now() - t0) / 1000).toFixed(1)
  console.log(`time: ${seconds}s`)
  if (status.status === 'succeeded' && html.length > 0) {
    console.log('RESULT: ok')
    code = 0
  } else {
    console.log('RESULT: run did not produce an HTML artifact')
  }
} catch (err) {
  if (errorMessage(err) !== 'no runtime') console.error('smoke failed:', errorMessage(err))
} finally {
  await srv.stop()
  if (!args.includes('--keep-data')) {
    try {
      rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 })
    } catch {
      console.error(`could not remove ${root}; delete it manually`)
    }
  }
}
process.exit(process.exitCode ?? code)
