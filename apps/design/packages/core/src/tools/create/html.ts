import * as v from 'valibot'

import type { SceneGraph } from '@open-pencil/scene-graph'
import { applyGraphTransfer, prepareGraphTransfer } from '@open-pencil/scene-graph/transfer'

import type { FigmaAPI } from '#core/figma-api'
import { graphOf } from '#core/figma-api/graph'
import { prepareSlotInsertion } from '#core/figma-api/slots'
import { readHTMLDocument } from '#core/io/formats/html/import'
import { defineTool } from '#core/tools/schema'

const DEFAULT_PAGE_NAME = 'HTML import'

function countLayers(graph: SceneGraph, ids: readonly string[]): number {
  let count = 0
  const stack = [...ids]
  for (let id = stack.pop(); id !== undefined; id = stack.pop()) {
    const node = graph.getNode(id)
    if (!node) continue
    count += 1
    for (const child of node.childIds) stack.push(child)
  }
  return count
}

/**
 * Lays `html` out with the HTML engine, as `readHTMLDocument` does, and copies its layers into the
 * document under `parentId`, or onto a new page named `name` when no parent is given. The layout
 * waits outside the caller's edit, so the layers come in one step. The markup comes from an agent
 * or a tool call, so it loads only what it carries in `data:` URLs, nothing from the network or
 * from disk; a prototype's screens come with their own files already inlined
 * (`src/app/prototype/bundle.ts`).
 */
export async function importHTMLLayers(
  figma: FigmaAPI,
  html: string,
  options: { name?: string; parentId?: string } = {}
): Promise<{ pageId: string; ids: string[]; nodeCount: number } | null> {
  const graph = graphOf(figma)
  const checkParent = (id: string) => {
    if (!graph.getNode(id)) throw new Error(`Parent ${id} not found`)
    prepareSlotInsertion(graph, id, 'import_html')
  }
  // A parent that cannot take layers is refused before the page is laid out.
  if (options.parentId) checkParent(options.parentId)
  const { graph: source } = await graph.waitOutsideEdit(
    readHTMLDocument(html, { pageName: options.name, resources: 'inline' })
  )
  const sourcePage = source.getPages().at(0)
  const rootIds = sourcePage ? source.getChildren(sourcePage.id).map((node) => node.id) : []
  if (rootIds.length === 0) return null

  let parentId = options.parentId
  let pageId = figma.currentPage.id
  if (parentId) {
    // The parent may have been removed while the page was laid out.
    checkParent(parentId)
  } else {
    const page = figma.createPage()
    page.name = options.name ?? DEFAULT_PAGE_NAME
    parentId = page.id
    pageId = page.id
  }
  const plan = prepareGraphTransfer({
    source,
    rootIds,
    dependencyPageIds: [],
    target: graph,
    parentId
  })
  applyGraphTransfer(graph, plan)
  return { pageId, ids: [...plan.rootIds], nodeCount: countLayers(graph, plan.rootIds) }
}

export const importHTML = defineTool({
  name: 'import_html',

  description:
    'Import an HTML page (with its <style> blocks and inline styles) as editable layers, laid out as a browser lays it out: frames for boxes with their fills, strokes, radii, shadows, and auto layout, and text layers with their fonts and colors. Only data: URLs load; linked files on the web or on disk are not fetched. Without parent_id the layers go on a new page named `name`. Returns the page id, the top-level layer ids, and the number of layers.',
  execution: { kind: 'async', mutation: 'document' },
  input: v.strictObject({
    html: v.pipe(v.string(), v.description('HTML markup: a whole document or a fragment')),
    name: v.optional(
      v.pipe(v.string(), v.description(`Name of the new page (default: "${DEFAULT_PAGE_NAME}")`))
    ),
    parent_id: v.optional(
      v.pipe(v.string(), v.description('Parent node ID; the layers go there instead of a new page'))
    )
  }),
  execute: async (figma, args) => {
    if (!args.html.trim()) return { error: 'html parameter is required' }
    const result = await importHTMLLayers(figma, args.html, {
      name: args.name,
      parentId: args.parent_id
    })
    if (!result) return { error: 'The HTML has nothing OpenPencil can draw' }
    return { page_id: result.pageId, ids: result.ids, node_count: result.nodeCount }
  }
})
