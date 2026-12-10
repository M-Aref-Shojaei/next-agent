import { describe, expect, test } from 'bun:test'

import { FigmaAPI } from '@open-pencil/core/figma-api'
import { importHTML } from '@open-pencil/core/tools'
import { SceneGraph, type SceneNode } from '@open-pencil/scene-graph'

import { graphOf } from '#core/figma-api/graph'

/** The HTML engine's first load takes seconds. */
const LAYOUT_TIMEOUT_MS = 30_000

const CARD = `<!doctype html><html><head><style>
  body { margin: 0 }
  #card { width: 240px; height: 120px; background: #ff0000; padding: 16px }
  h1 { font: 700 20px Inter; color: #0000ff; margin: 0 }
</style></head><body><div id="card"><h1>Hello directions</h1></div></body></html>`

function descendants(graph: SceneGraph, id: string): SceneNode[] {
  const node = graph.getNode(id)
  if (!node) return []
  return [node, ...node.childIds.flatMap((child) => descendants(graph, child))]
}

describe('import_html', () => {
  test(
    'lays HTML out as editable layers on a new page named after the import',
    async () => {
      const figma = new FigmaAPI(new SceneGraph())
      const graph = graphOf(figma)
      const pagesBefore = graph.getPages().length

      const result = (await importHTML.execute(figma, { html: CARD, name: 'Minimal' })) as {
        page_id: string
        ids: string[]
        node_count: number
      }

      expect(graph.getPages()).toHaveLength(pagesBefore + 1)
      const page = graph.getNode(result.page_id)
      expect(page?.type).toBe('CANVAS')
      expect(page?.name).toBe('Minimal')
      const layers = result.ids.flatMap((id) => descendants(graph, id))
      expect(result.node_count).toBe(layers.length)

      const card = layers.find((node) => node.name === 'card')
      expect(card?.type).toBe('FRAME')
      expect(card?.width).toBe(272)
      expect(card?.fills).toMatchObject([{ type: 'SOLID', color: { r: 1, g: 0, b: 0 } }])

      const text = layers.find((node) => node.type === 'TEXT')
      expect(text?.text).toBe('Hello directions')
      // Text a container holds is one layer, with the element's styles as a run over its characters.
      const textFills = text?.styleRuns[0]?.style.fills ?? text?.fills
      expect(textFills).toMatchObject([{ type: 'SOLID', color: { r: 0, g: 0, b: 1 } }])
      expect(card && text && descendants(graph, card.id).includes(text)).toBe(true)
    },
    LAYOUT_TIMEOUT_MS
  )

  test(
    'puts the layers under parent_id when one is given',
    async () => {
      const figma = new FigmaAPI(new SceneGraph())
      const frame = figma.createFrame()
      const pages = graphOf(figma).getPages().length

      const result = (await importHTML.execute(figma, {
        html: '<div style="width:10px;height:10px;background:#000"></div>',
        parent_id: frame.id
      })) as { page_id: string; ids: string[] }

      expect(graphOf(figma).getPages()).toHaveLength(pages)
      expect(result.page_id).toBe(figma.currentPage.id)
      expect(result.ids.length).toBeGreaterThan(0)
      for (const id of result.ids) expect(graphOf(figma).getNode(id)?.parentId).toBe(frame.id)
    },
    LAYOUT_TIMEOUT_MS
  )

  test('answers an error for markup without layers, and changes nothing', async () => {
    const figma = new FigmaAPI(new SceneGraph())
    const before = [...graphOf(figma).nodes.keys()]
    const result = await importHTML.execute(figma, { html: '' })
    expect(result).toEqual({ error: 'html parameter is required' })
    expect([...graphOf(figma).nodes.keys()]).toEqual(before)
  })
})
