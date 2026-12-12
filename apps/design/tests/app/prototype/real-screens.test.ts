import { describe, expect, test } from 'bun:test'

import { SceneGraph } from '@open-pencil/scene-graph'
import { MINUTE_MS } from '@open-pencil/std/timing'

import { createOpenDesignClient } from '@/app/directions/client'
import { bundlePrototype } from '@/app/prototype/bundle'
import { startPrototype } from '@/app/prototype/orchestrate'
import { exportScreens } from '@/app/prototype/screens'

/**
 * Manual: two screens drawn on a canvas, linked by a real agent into a prototype the player can
 * click through. Start the server (`node tools/dev/open-design/src/server.ts start`) and run
 *
 *   OPEN_DESIGN_URL=http://127.0.0.1:<port> OPEN_DESIGN_AGENT=hermes \
 *     bun test tests/app/prototype/real-screens.test.ts
 *
 * Skipped without OPEN_DESIGN_URL. A local model takes minutes.
 */
const url = process.env.OPEN_DESIGN_URL
const REAL_RUN_TIMEOUT_MS = 30 * MINUTE_MS

function screen(graph: SceneGraph, name: string, lines: string[]) {
  const frame = graph.createNode('FRAME', graph.getPages()[0].id, {
    name,
    width: 390,
    height: 844,
    layoutMode: 'VERTICAL',
    itemSpacing: 16,
    paddingTop: 48,
    paddingLeft: 24,
    paddingRight: 24
  })
  for (const text of lines) graph.createNode('TEXT', frame.id, { name: text, text })
  return frame
}

describe('a real prototype from canvas screens', () => {
  test.if(Boolean(url))(
    'links the drawn screens, keeping their text',
    async () => {
      const graph = new SceneGraph()
      const login = screen(graph, 'Log in', ['Welcome back', 'Email', 'Password', 'Log in'])
      const home = screen(graph, 'Home', ['Your orders', 'Order #1042 · On the way', 'Settings'])
      const seed = await exportScreens(graph, [login.id, home.id])
      const client = createOpenDesignClient({
        url: url ?? '',
        token: process.env.OPEN_DESIGN_TOKEN ?? ''
      })
      const started = performance.now()
      const session = startPrototype(
        client,
        {
          brief: 'The Log in button goes to Home. Settings on Home goes back to Log in.',
          platform: 'mobile',
          agentId: process.env.OPEN_DESIGN_AGENT ?? 'hermes',
          designMd: null,
          seedHtml: null,
          screens: seed
        },
        (state) => {
          if (state.phase !== 'running') console.warn(`prototype: ${state.phase}`)
        }
      )
      await session.settled
      const seconds = (performance.now() - started) / 1000
      expect(session.state.error).toBeNull()
      const prototype = session.state.prototype
      expect(prototype).not.toBeNull()
      if (!prototype) return
      const bundle = bundlePrototype(prototype)
      const pages = prototype.files.filter((file) => file.name.endsWith('.html'))
      const all = pages.map((file) => file.content).join('\n')
      console.warn(
        `real screens prototype: ${seconds.toFixed(0)} s, ${session.state.events} events, ` +
          `files ${prototype.files.map((file) => file.name).join(', ')}, ` +
          `${bundle.screens.length} screens`
      )
      expect(bundle.screens.length).toBeGreaterThanOrEqual(2)
      expect(all).toContain('Welcome back')
      expect(all).toContain('Your orders')
      expect(all).toMatch(/href="home\.html"/)
    },
    REAL_RUN_TIMEOUT_MS
  )
})
