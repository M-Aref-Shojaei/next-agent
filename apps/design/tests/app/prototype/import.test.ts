import { describe, expect, test } from 'bun:test'

import { FigmaAPI } from '@open-pencil/core/figma-api'
import { SceneGraph } from '@open-pencil/scene-graph'

import { importScreens, wrapScreenHTML, type ToolCaller } from '@/app/prototype/import'

/** The HTML engine's first load takes seconds. */
const LAYOUT_TIMEOUT_MS = 30_000

const SCREENS = ['Home', 'Menu', 'Checkout'].map((title, index) => ({
  title,
  html: `<!doctype html><html><head><style>body{margin:0;background:#eeeeee}.s{height:200px;background:#${index}0${index}0${index}0}</style></head><body><header class="s"><h1>${title}</h1></header><section class="s"><p>${title} body</p></section></body></html>`
}))

function setup() {
  const figma = new FigmaAPI(new SceneGraph())
  const calls: string[] = []
  const call: ToolCaller = async (def, args) => {
    calls.push(def.name)
    return def.execute(figma, args)
  }
  return { figma, call, calls }
}

describe('wrapping a screen for import', () => {
  test('puts the body content in one block that keeps the body’s look', () => {
    const wrapped = wrapScreenHTML('<html><body class="b"><p>a</p><p>b</p></body></html>', 390)
    expect(wrapped).toBe(
      '<html><body class="b"><div style="background:inherit;color:inherit;font:inherit;width:390px;"><p>a</p><p>b</p></div></body></html>'
    )
  })

  test('wraps a fragment as a whole, with the engine’s width when none is given', () => {
    expect(wrapScreenHTML('<p>a</p>', null)).toBe(
      '<div style="background:inherit;color:inherit;font:inherit;"><p>a</p></div>'
    )
  })
})

describe('importing prototype screens', () => {
  test(
    'puts each screen on one new page as its own frame, side by side',
    async () => {
      const { figma, call, calls } = setup()
      const pagesBefore = figma.root.children.length
      const result = await importScreens(call, SCREENS, 'Shop prototype')

      expect(figma.root.children).toHaveLength(pagesBefore + 1)
      const page = figma.root.children.find((node) => node.id === result.pageId)
      expect(page?.name).toBe('Shop prototype')
      expect(result.frameIds).toHaveLength(3)
      expect(calls.filter((name) => name === 'import_html')).toHaveLength(3)

      const frames = result.frameIds.map((id) => figma.getNodeById(id))
      expect(frames.map((frame) => frame?.type)).toEqual(['FRAME', 'FRAME', 'FRAME'])
      expect(frames.map((frame) => frame?.name)).toEqual(['Home', 'Menu', 'Checkout'])
      // A page of two sections is still one frame, and nothing else is on the page.
      expect(page?.children.map((node) => node.id)).toEqual(result.frameIds)
      expect(frames.map((frame) => frame?.children.length)).toEqual([2, 2, 2])

      // Side by side: each starts to the right of the one before, and none overlap.
      for (let i = 1; i < frames.length; i++) {
        const before = frames[i - 1]
        const frame = frames[i]
        expect(frame && before && frame.x >= before.x + before.width).toBe(true)
      }
      expect(result.nodeCount).toBeGreaterThanOrEqual(3)
    },
    LAYOUT_TIMEOUT_MS
  )

  test(
    'imports a single screen as one frame on a new page',
    async () => {
      const { figma, call } = setup()
      const result = await importScreens(call, SCREENS.slice(0, 1), 'One')
      expect(result.frameIds).toHaveLength(1)
      expect(figma.getNodeById(result.frameIds[0])?.name).toBe('Home')
    },
    LAYOUT_TIMEOUT_MS
  )

  test('stops when a screen has no HTML', async () => {
    const { call } = setup()
    const failing = [{ title: 'Empty', html: '   ' }]
    await expect(importScreens(call, failing, 'Broken')).rejects.toThrow(/Empty has no HTML/)
  })

  test(
    'lays screens out at the width of a phone when asked',
    async () => {
      const { figma, call } = setup()
      const result = await importScreens(call, SCREENS.slice(0, 2), 'Phone', 390)
      expect(result.frameIds.map((id) => figma.getNodeById(id)?.width)).toEqual([390, 390])
    },
    LAYOUT_TIMEOUT_MS
  )

  test('has nothing to do without screens', async () => {
    const { call, calls } = setup()
    await expect(importScreens(call, [], 'None')).rejects.toThrow(/no screens/i)
    expect(calls).toEqual([])
  })
})
