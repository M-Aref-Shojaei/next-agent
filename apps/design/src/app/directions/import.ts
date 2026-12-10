import * as v from 'valibot'

import { importHTML } from '@open-pencil/core/tools'

import { runEditorTool } from '@/app/ai/tools/runner'
import { makeFigmaFromStore } from '@/app/automation/bridge/figma-factory'
import type { EditorStore } from '@/app/editor/active-store'

const importedSchema = v.object({
  page_id: v.string(),
  ids: v.array(v.string()),
  node_count: v.number()
})
const toolErrorSchema = v.object({ error: v.string() })

export type ImportedDirection = { pageId: string; nodeCount: number }

/**
 * Puts a direction's page into the document as editable layers on a new page, through the same
 * `import_html` tool the AI chat and MCP use, as one undo step, and shows that page.
 */
export async function importDirectionToCanvas(
  store: EditorStore,
  html: string,
  pageName: string
): Promise<ImportedDirection> {
  const result = await runEditorTool({
    store,
    figma: makeFigmaFromStore(store),
    def: importHTML,
    args: { html, name: pageName }
  })
  const imported = v.safeParse(importedSchema, result)
  if (!imported.success) {
    const failed = v.safeParse(toolErrorSchema, result)
    throw new Error(failed.success ? failed.output.error : 'The page could not be imported')
  }
  await store.switchPage(imported.output.page_id)
  return { pageId: imported.output.page_id, nodeCount: imported.output.node_count }
}
