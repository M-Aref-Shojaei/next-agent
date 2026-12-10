import { afterEach, describe, expect, test } from 'bun:test'

import {
  OpenDesignError,
  createOpenDesignClient,
  mainHTMLFile,
  type OpenDesignFile
} from '@/app/directions/client'

import { fakeDaemon, sseResponse } from '#tests/helpers/directions/daemon'

const TOKEN = 'a'.repeat(64)
const FAST = { pollMs: 5, retryMs: 5, reconnectMs: 5 }

let stops: Array<() => void> = []
afterEach(() => {
  for (const stop of stops) stop()
  stops = []
})

function daemon(routes: Parameters<typeof fakeDaemon>[0]) {
  const server = fakeDaemon(routes)
  stops.push(server.stop)
  const client = createOpenDesignClient({ url: server.url, token: TOKEN }, FAST)
  return { server, client }
}

async function caught(promise: Promise<unknown>): Promise<OpenDesignError> {
  try {
    await promise
  } catch (error) {
    if (error instanceof OpenDesignError) return error
    throw error
  }
  throw new Error('expected a rejection')
}

describe('Open Design client', () => {
  test('names the skill a run follows only when asked', async () => {
    const { server, client } = daemon({ 'POST /api/runs': () => Response.json({ runId: 'run-1' }) })
    await client.startRun({ projectId: 'p1', agentId: 'hermes', message: 'm' })
    await client.startRun({
      projectId: 'p1',
      agentId: 'hermes',
      message: 'm',
      skillId: 'web-prototype'
    })
    expect(server.received[0].body).not.toHaveProperty('skillId')
    expect(server.received[1].body).toMatchObject({ skillId: 'web-prototype' })
  })

  test('creates a project and a run with the token and the documented bodies', async () => {
    const { server, client } = daemon({
      'POST /api/projects': () => Response.json({ project: {} }),
      'POST /api/runs': () => Response.json({ runId: 'run-1' })
    })
    await client.createProject('p1', 'Direction')
    const runId = await client.startRun({ projectId: 'p1', agentId: 'hermes', message: 'brief' })

    expect(runId).toBe('run-1')
    expect(server.received.map((r) => `${r.method} ${r.path}`)).toEqual([
      'POST /api/projects',
      'POST /api/runs'
    ])
    expect(server.received.every((r) => r.authorization === `Bearer ${TOKEN}`)).toBe(true)
    expect(server.received[0].body).toEqual({ id: 'p1', name: 'Direction' })
    expect(server.received[1].body).toMatchObject({
      projectId: 'p1',
      agentId: 'hermes',
      message: 'brief',
      clientRequestId: expect.any(String)
    })
  })

  test('waits out RUN_IN_PROGRESS from the turn before', async () => {
    let calls = 0
    const { client } = daemon({
      'POST /api/runs': () =>
        ++calls < 3
          ? Response.json({ error: { code: 'RUN_IN_PROGRESS', message: 'busy' } }, { status: 409 })
          : Response.json({ runId: 'run-3' })
    })
    expect(await client.startRun({ projectId: 'p', agentId: 'a', message: 'm' })).toBe('run-3')
    expect(calls).toBe(3)
  })

  test('reports other daemon errors with their status and code', async () => {
    const { client } = daemon({
      'POST /api/runs': () =>
        Response.json({ error: { code: 'AGENT_UNAVAILABLE', message: 'no' } }, { status: 400 })
    })
    const error = await caught(client.startRun({ projectId: 'p', agentId: 'a', message: 'm' }))
    expect(error.code).toBe('http')
    expect(error.status).toBe(400)
    expect(error.apiCode).toBe('AGENT_UNAVAILABLE')
  })

  test('follows the event stream to its end, joining multi-line data', async () => {
    const seen: Array<{ event: string; data: string }> = []
    const { client } = daemon({
      'GET /api/runs/r1/events': () =>
        sseResponse([
          'id: 1\nevent: start\ndata: {"a":\n',
          'data: 1}\n\n: keep-alive\n\nid: 2\r\nevent: agent\r\ndata: text\r\n\r\n',
          'id: 3\nevent: end\ndata: {"status":"succeeded"}\n\n'
        ])
    })
    const status = await client.followRun('r1', { onEvent: (e) => seen.push(e) })
    expect(status).toBe('succeeded')
    expect(seen.map((e) => e.event)).toEqual(['start', 'agent', 'end'])
    expect(seen[0].data).toBe('{"a":\n1}')
  })

  test('reconnects from the last event id when the stream drops before the end', async () => {
    let opened = 0
    const { server, client } = daemon({
      'GET /api/runs/r1/events': () =>
        ++opened === 1
          ? sseResponse(['id: 7\nevent: agent\ndata: x\n\n'])
          : sseResponse(['id: 8\nevent: end\ndata: {"status":"failed"}\n\n'])
    })
    expect(await client.followRun('r1')).toBe('failed')
    const streams = server.received.filter((r) => r.path.endsWith('/events'))
    expect(streams.map((r) => r.lastEventId)).toEqual([null, '7'])
  })

  test('gives up on a stream that keeps dropping while the run is still active', async () => {
    const { client } = daemon({
      'GET /api/runs/r1/events': () => sseResponse([]),
      'GET /api/runs/r1': () => Response.json({ id: 'r1', status: 'running' })
    })
    expect((await caught(client.followRun('r1'))).code).toBe('stream-lost')
  })

  test('a connection that delivered events resets the reconnect budget', async () => {
    // A long run whose stream drops now and then: every connection brings news, so it never
    // runs out of reconnects, unlike a stream that keeps closing empty.
    let opened = 0
    const { client } = daemon({
      'GET /api/runs/r1/events': () =>
        ++opened <= 12
          ? sseResponse([`id: ${opened}\nevent: agent\ndata: x\n\n`])
          : sseResponse(['event: end\ndata: {"status":"succeeded"}\n\n']),
      'GET /api/runs/r1': () => Response.json({ id: 'r1', status: 'running' })
    })
    expect(await client.followRun('r1')).toBe('succeeded')
    expect(opened).toBe(13)
  })

  test('still gives up after a few empty connections in a row', async () => {
    let opened = 0
    const { client } = daemon({
      'GET /api/runs/r1/events': () =>
        ++opened === 1 ? sseResponse(['id: 1\nevent: agent\ndata: x\n\n']) : sseResponse([]),
      'GET /api/runs/r1': () => Response.json({ id: 'r1', status: 'running' })
    })
    expect((await caught(client.followRun('r1'))).code).toBe('stream-lost')
    // The first connection, then the budget of empty ones.
    expect(opened).toBe(7)
  })

  test('refuses to start a run on the hosted amr agent', async () => {
    const { server, client } = daemon({ 'POST /api/runs': () => Response.json({ runId: 'r' }) })
    await expect(
      client.startRun({ projectId: 'p1', agentId: 'amr', message: 'm' })
    ).rejects.toThrow(/amr/)
    expect(server.received).toHaveLength(0)
  })

  test('takes the run status when a dropping stream belongs to a finished run', async () => {
    const { client } = daemon({
      'GET /api/runs/r1/events': () => sseResponse([]),
      'GET /api/runs/r1': () => Response.json({ id: 'r1', status: 'canceled' })
    })
    expect(await client.followRun('r1')).toBe('canceled')
  })

  test('stops following when the caller aborts', async () => {
    const { client } = daemon({
      'GET /api/runs/r1/events': () => sseResponse(['event: agent\ndata: x\n\n'], { hold: true })
    })
    const controller = new AbortController()
    const following = client.followRun('r1', {
      signal: controller.signal,
      onEvent: () => controller.abort()
    })
    await expect(following).rejects.toThrow()
  })

  test('waits until no run of the project is queued or running', async () => {
    let polls = 0
    const { server, client } = daemon({
      'GET /api/runs': () => {
        polls++
        const second = polls < 3 ? 'queued' : 'succeeded'
        return Response.json({
          runs: [
            { id: 'a', status: 'succeeded' },
            { id: 'b', status: second }
          ]
        })
      }
    })
    const runs = await client.waitForIdle('p 1')
    expect(runs.map((r) => r.status)).toEqual(['succeeded', 'succeeded'])
    expect(server.received[0].path).toBe('/api/runs?projectId=p%201')
  })

  test('times out a project whose runs never settle', async () => {
    const { client } = daemon({
      'GET /api/runs': () => Response.json([{ id: 'a', status: 'running' }])
    })
    expect((await caught(client.waitForIdle('p', { timeoutMs: 20 }))).code).toBe('timeout')
  })

  test('cancels a run on its cancel route', async () => {
    const { server, client } = daemon({
      'POST /api/runs/r1/cancel': () => Response.json({ ok: true })
    })
    await client.cancelRun('r1')
    expect(server.received.map((r) => `${r.method} ${r.path}`)).toEqual([
      'POST /api/runs/r1/cancel'
    ])
  })

  test('reads a project file as text and lists agents', async () => {
    const { client } = daemon({
      'GET /api/projects/p1/files/site/index.html': () => new Response('<h1>hi</h1>'),
      'GET /api/agents': () =>
        Response.json({ agents: [{ id: 'hermes', name: 'Hermes', available: true, bin: 'h' }] })
    })
    expect(await client.readFile('p1', 'site/index.html')).toBe('<h1>hi</h1>')
    expect(await client.listAgents()).toEqual([{ id: 'hermes', name: 'Hermes', available: true }])
  })

  test('rejects an answer that does not have the documented shape', async () => {
    const { client } = daemon({ 'GET /api/agents': () => Response.json({ nope: true }) })
    expect((await caught(client.listAgents())).code).toBe('invalid-response')
  })

  test('says the daemon is unreachable when nothing listens', async () => {
    const server = fakeDaemon({})
    server.stop()
    const client = createOpenDesignClient({ url: server.url, token: TOKEN }, FAST)
    expect((await caught(client.listAgents())).code).toBe('unreachable')
  })
})

describe('the main HTML file of a run', () => {
  const file = (name: string, mtime = 0): OpenDesignFile => ({ name, mtime })

  test('is index.html when there is one', () => {
    expect(mainHTMLFile([file('about.html', 9), file('index.html', 1)])?.name).toBe('index.html')
  })

  test('is otherwise the page changed last, never a hidden frame or another type', () => {
    const files = [
      file('a.html', 1),
      file('b.htm', 5),
      file('.od-frames/x.html', 9),
      file('c.css', 9)
    ]
    expect(mainHTMLFile(files)?.name).toBe('b.htm')
    expect(mainHTMLFile([file('notes.md')])).toBeNull()
  })
})
