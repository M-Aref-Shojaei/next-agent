import { describe, expect, test } from 'bun:test'

import { FigmaAPI } from '@open-pencil/core/figma-api'
import { importHTML } from '@open-pencil/core/tools'
import { SceneGraph } from '@open-pencil/scene-graph'
import { MINUTE_MS } from '@open-pencil/std/timing'

import { createOpenDesignClient } from '@/app/directions/client'
import { startDirections } from '@/app/directions/orchestrate'

/**
 * Manual: one real direction end to end against a running Open Design server, then its page
 * imported as layers. Start the server (`node tools/dev/open-design/src/server.ts start`) and run
 *
 *   OPEN_DESIGN_URL=http://127.0.0.1:<port> OPEN_DESIGN_AGENT=hermes \
 *     bun test tests/app/directions/real.test.ts
 *
 * Skipped without OPEN_DESIGN_URL. A local model takes minutes.
 */
const url = process.env.OPEN_DESIGN_URL
const REAL_RUN_TIMEOUT_MS = 30 * MINUTE_MS

describe('a real direction', () => {
  test.if(Boolean(url))(
    'is designed by the agent and imports as layers',
    async () => {
      const client = createOpenDesignClient({
        url: url ?? '',
        token: process.env.OPEN_DESIGN_TOKEN ?? ''
      })
      const started = performance.now()
      const session = startDirections(
        client,
        {
          brief:
            'A landing page for a neighbourhood coffee shop: a headline, a short paragraph, opening hours, and one button.',
          count: 1,
          agentId: process.env.OPEN_DESIGN_AGENT ?? 'hermes',
          designMd: null,
          critique: process.env.OPEN_DESIGN_CRITIQUE === '1'
        },
        (_, state) => {
          if (state.phase !== 'running') console.warn(`direction: ${state.phase}`)
        }
      )
      await session.settled
      const [direction] = session.directions
      const seconds = (performance.now() - started) / 1000
      expect(direction.error).toBeNull()
      expect(direction.html).toBeTruthy()

      const figma = new FigmaAPI(new SceneGraph())
      const result = (await importHTML.execute(figma, {
        html: direction.html ?? '',
        name: 'Real direction'
      })) as { node_count: number }
      console.warn(
        `real direction: ${seconds.toFixed(0)} s, ${direction.events} events, ` +
          `${(direction.html ?? '').length} bytes of HTML, ${result.node_count} layers, ` +
          `critique ${direction.critique.state}, lint ${JSON.stringify(direction.lint)}`
      )
      expect(result.node_count).toBeGreaterThan(1)
    },
    REAL_RUN_TIMEOUT_MS
  )
})
