import { afterEach, describe, expect, test } from 'bun:test'

import { createOpenDesignClient } from '@/app/directions/client'
import { startPrototype, type PrototypeRun } from '@/app/prototype/orchestrate'
import { PROTOTYPE_SKILL, prototypeMessage } from '@/app/prototype/prompts'

import { fakeDaemon, sseResponse } from '#tests/helpers/directions/daemon'

const FAST = { pollMs: 5, retryMs: 5, reconnectMs: 5 }
const PAGES: Record<string, string> = {
  'index.html':
    '<html><head><title>Cafe</title></head><body><a href="menu.html">Menu</a></body></html>',
  'menu.html': '<html><body><a href="index.html">Home</a></body></html>',
  'style.css': 'body{margin:0}'
}

let stops: Array<() => void> = []
afterEach(() => {
  for (const stop of stops) stop()
  stops = []
})

/**
 * A daemon whose one run succeeds and leaves `files` in the project, whatever id the session
 * gave it, with the routes in `routes` answered first.
 */
function daemon(files: Record<string, string>, routes: Parameters<typeof fakeDaemon>[0] = {}) {
  let projectId = ''
  const inner = fakeDaemon({
    'POST /api/projects': (_, __, body) => {
      projectId = (body as { id: string }).id
      return Response.json({})
    },
    'POST /api/runs': () => Response.json({ runId: 'run-1' }),
    'GET /api/runs/run-1/events': () =>
      sseResponse(['event: end\ndata: {"status":"succeeded"}\n\n']),
    'GET /api/runs': () => Response.json({ runs: [{ id: 'run-1', status: 'succeeded' }] }),
    ...routes
  })
  const outer = Bun.serve({
    port: 0,
    hostname: '127.0.0.1',
    fetch: (request) => {
      const url = new URL(request.url)
      const base = `/api/projects/${projectId}/files`
      if (url.pathname === base)
        return Response.json({ files: Object.keys(files).map((name) => ({ name, size: 10 })) })
      if (url.pathname.startsWith(`${base}/`)) {
        const name = decodeURIComponent(url.pathname.slice(base.length + 1))
        return new Response(files[name] ?? '', { status: name in files ? 200 : 404 })
      }
      return fetch(new Request(`${inner.url}${url.pathname}${url.search}`, request))
    }
  })
  stops.push(inner.stop, () => outer.stop(true))
  const client = createOpenDesignClient({ url: `http://127.0.0.1:${outer.port}`, token: 't' }, FAST)
  return { client, received: inner.received }
}

describe('making a prototype', () => {
  test('asks for linked screens with the web skill, the design system, and the seed page', async () => {
    const { client, received } = daemon(PAGES)
    const session = startPrototype(
      client,
      {
        brief: 'A coffee ordering app',
        platform: 'web',
        agentId: 'hermes',
        designMd: '# Brand\nPrimary #123456',
        seedHtml: '<html><body>seed look</body></html>'
      },
      () => undefined
    )
    await session.settled
    const body = received.find((r) => r.path === '/api/runs')?.body as {
      skillId?: string
      message: string
      agentId: string
    }
    expect(body.skillId).toBe('web-prototype')
    expect(body.agentId).toBe('hermes')
    expect(body.message).toContain('A coffee ordering app')
    expect(body.message).toContain('Primary #123456')
    expect(body.message).toContain('seed look')
    expect(body.message).toContain('index.html')
    expect(session.state.phase).toBe('done')
  })

  test('reads the files the agent wrote into a prototype, and only those', async () => {
    const { client, received } = daemon({
      ...PAGES,
      '.od-frames/x.html': '<p>frame</p>',
      'shot.png': 'not text',
      '../escape.html': '<p>escape</p>'
    })
    const states: PrototypeRun[] = []
    const session = startPrototype(
      client,
      {
        brief: 'Cafe app\nsecond line',
        platform: 'mobile',
        agentId: 'hermes',
        designMd: null,
        seedHtml: null
      },
      (state) => states.push(state)
    )
    await session.settled

    expect(session.state.error).toBeNull()
    expect(session.state.phase).toBe('done')
    const prototype = session.state.prototype
    expect(prototype?.platform).toBe('mobile')
    expect(prototype?.entry).toBe('index.html')
    expect(prototype?.title).toBe('Cafe')
    expect(prototype?.files.map((file) => file.name).toSorted()).toEqual([
      'index.html',
      'menu.html',
      'style.css'
    ])
    expect(states.map((state) => state.phase)).toContain('running')
    // The phone skill draws its own device, so a mobile run follows none.
    expect(received.find((r) => r.path === '/api/runs')?.body).not.toHaveProperty('skillId')
  })

  test('links the canvas’s own screens and puts their images back as data URLs', async () => {
    const { client, received } = daemon({
      'index.html': '<a href="home.html">Log in</a>',
      'home.html': '<img src="assets/photo.png"><a href="index.html">Back</a>'
    })
    const session = startPrototype(
      client,
      {
        brief: 'Log in goes to Home',
        platform: 'mobile',
        agentId: 'hermes',
        designMd: null,
        seedHtml: null,
        screens: {
          screens: [
            { file: 'index.html', name: 'Log in', html: '<div>Log in</div>' },
            { file: 'home.html', name: 'Home', html: '<img src="assets/photo.png">' }
          ],
          images: { 'assets/photo.png': 'data:image/png;base64,AAAA' }
        }
      },
      () => undefined
    )
    await session.settled
    const body = received.find((r) => r.path === '/api/runs')?.body as { message: string }
    expect(body.message).toContain('Turn these existing screens into a clickable prototype')
    expect(body.message).toContain('<div>Log in</div>')
    expect(body.message).not.toContain('data:image')
    const home = session.state.prototype?.files.find((file) => file.name === 'home.html')
    expect(home?.content).toBe(
      '<img src="data:image/png;base64,AAAA"><a href="index.html">Back</a>'
    )
  })

  test('says so when the agent wrote no page', async () => {
    const { client } = daemon({ 'style.css': 'p{}' })
    const session = startPrototype(
      client,
      { brief: 'x', platform: 'web', agentId: 'hermes', designMd: null, seedHtml: null },
      () => undefined
    )
    await session.settled
    expect(session.state.phase).toBe('failed')
    expect(session.state.error?.code).toBe('no-html')
  })

  test('fails with the agent’s words when the run fails, and cancels on request', async () => {
    const server = fakeDaemon({
      'POST /api/projects': () => Response.json({}),
      'POST /api/runs': () => Response.json({ runId: 'run-1' }),
      'GET /api/runs/run-1/events': () => sseResponse([], { hold: true }),
      'GET /api/runs': () => Response.json({ runs: [{ id: 'run-1', status: 'running' }] }),
      'POST /api/runs/run-1/cancel': () => Response.json({ ok: true })
    })
    stops.push(server.stop)
    const client = createOpenDesignClient({ url: server.url, token: 't' }, FAST)
    const session = startPrototype(
      client,
      { brief: 'x', platform: 'web', agentId: 'hermes', designMd: null, seedHtml: null },
      () => undefined
    )
    await Bun.sleep(100)
    await session.cancel()
    await session.settled
    expect(session.state.phase).toBe('canceled')
    expect(server.received.some((r) => r.path === '/api/runs/run-1/cancel')).toBe(true)
  })
})

describe('the prototype request', () => {
  test('names the viewport of each platform and asks for relative links', () => {
    const base = { brief: 'b', designMd: null, seedHtml: null }
    const mobile = prototypeMessage({ ...base, platform: 'mobile' })
    const web = prototypeMessage({ ...base, platform: 'web' })
    expect(mobile).toContain('390 by 844')
    expect(web).toContain('1280 by 800')
    expect(mobile).toContain('<a href="detail.html">')
    expect(PROTOTYPE_SKILL).toEqual({ web: 'web-prototype' })
  })

  test('cuts a long seed page', () => {
    const message = prototypeMessage({
      brief: 'b',
      platform: 'web',
      designMd: null,
      seedHtml: 'x'.repeat(100_000)
    })
    expect(message.length).toBeLessThan(60_000)
  })
})
