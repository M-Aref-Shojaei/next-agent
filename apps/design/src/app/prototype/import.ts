import * as v from 'valibot'

import { ALL_TOOLS, importHTML, type ToolDef } from '@open-pencil/core/tools'

import { runEditorTool } from '@/app/ai/tools/runner'
import { makeFigmaFromStore } from '@/app/automation/bridge/figma-factory'
import type { EditorStore } from '@/app/editor/active-store'

/** Space between screens on the canvas, in layout pixels. */
const SCREEN_GAP = 80

/**
 * `html` with the body's content inside one block, so the page imports as one frame, not one per
 * section. The block takes the body's background, color, and font; `width` fixes it to a phone's.
 */
export function wrapScreenHTML(html: string, width: number | null): string {
  const open = /<body[^>]*>/i.exec(html)
  const start = open ? open.index + open[0].length : 0
  const close = html.toLowerCase().lastIndexOf('</body')
  const end = close === -1 ? html.length : close
  const size = width === null ? '' : `width:${width}px;`
  return (
    `${html.slice(0, start)}<div style="background:inherit;color:inherit;font:inherit;${size}">` +
    `${html.slice(start, end)}</div>${html.slice(end)}`
  )
}

/** Calls an Next Agent Design tool and returns what it answered. */
export type ToolCaller = (def: ToolDef, args: Record<string, unknown>) => Promise<unknown>

export interface ScreenToImport {
  title: string
  /** The page's HTML with its styles in it. */
  html: string
}

export interface ImportedScreens {
  pageId: string
  /** One frame per screen, in screen order. */
  frameIds: string[]
  nodeCount: number
}

const importedSchema = v.object({
  page_id: v.string(),
  ids: v.pipe(v.array(v.string()), v.minLength(1)),
  node_count: v.number()
})
const toolErrorSchema = v.object({ error: v.string() })

function tool(name: string): ToolDef {
  const def = ALL_TOOLS.find((candidate) => candidate.name === name)
  if (!def) throw new Error(`The ${name} tool is not available`)
  return def
}

function failure(result: unknown): Error {
  const failed = v.safeParse(toolErrorSchema, result)
  return new Error(failed.success ? failed.output.error : 'The screen could not be imported')
}

/**
 * Puts each screen on the canvas through the `import_html` tool, as the AI chat and MCP do: the
 * first on a new page named `pageName`, the others onto that page, each as its own frame named
 * after its screen (a page of several sections is still one frame), then laid out in one row with the `arrange` tool.
 */
export async function importScreens(
  call: ToolCaller,
  screens: readonly ScreenToImport[],
  pageName: string,
  /** The width every screen lays out at, or null for the HTML engine's window. */
  width: number | null = null
): Promise<ImportedScreens> {
  if (screens.length === 0) throw new Error('There are no screens to import')
  const renameLayer = tool('update_node')
  let pageId = ''
  let nodeCount = 0
  const frameIds: string[] = []
  for (const screen of screens) {
    if (!screen.html.trim()) throw new Error(`${screen.title} has no HTML`)
    const html = wrapScreenHTML(screen.html, width)
    const result = await call(
      importHTML,
      pageId ? { html, parent_id: pageId } : { html, name: pageName }
    )
    const imported = v.safeParse(importedSchema, result)
    if (!imported.success) throw failure(result)
    // Onto an existing page the tool names the page in view, which is not the new one.
    pageId ||= imported.output.page_id
    nodeCount += imported.output.node_count
    const [frameId] = imported.output.ids
    frameIds.push(frameId)
    await call(renameLayer, { id: frameId, name: screen.title })
  }
  if (frameIds.length > 1)
    await call(tool('arrange'), { ids: frameIds, mode: 'row', gap: SCREEN_GAP })
  return { pageId, frameIds, nodeCount }
}

/** `importScreens` into a document, as one tool call at a time through its editor. */
export async function importScreensToCanvas(
  store: EditorStore,
  screens: readonly ScreenToImport[],
  pageName: string,
  width: number | null = null
): Promise<ImportedScreens> {
  const figma = makeFigmaFromStore(store)
  const imported = await importScreens(
    (def, args) => runEditorTool({ store, figma, def, args }),
    screens,
    pageName,
    width
  )
  await store.switchPage(imported.pageId)
  return imported
}
