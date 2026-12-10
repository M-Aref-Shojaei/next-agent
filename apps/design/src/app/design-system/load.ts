import type { EditorStore } from '@/app/editor/active-store'

import { DesignSystemError } from './errors'
import type { DesignSystemTokens } from './types'

/** The token reader and planner load with the first design system, as the token import's do. */
const loadDesignTokens = () => import('@open-pencil/core/io/formats/design-tokens')

/** What loading a design system added to the document. */
export interface DesignSystemLoad {
  collectionId: string
  collection: string
  added: number
  updated: number
  skipped: number
}

/** The part of the editor loading needs: its graph, and the undoable token import. */
export type DesignSystemTarget = Pick<EditorStore, 'graph' | 'importDesignTokens'>

/**
 * Loads a design system into the document as a variable collection named after it, one undo step.
 * A collection of the same name is updated in place, so scanning a folder again refreshes it.
 *
 * @throws DesignSystemError `invalid-tokens` when the importer finds no collection in the files.
 */
export async function loadDesignSystem(
  target: DesignSystemTarget,
  tokens: DesignSystemTokens
): Promise<DesignSystemLoad> {
  const { readDesignTokens, defaultTokenImportOptions, planTokenImport } = await loadDesignTokens()
  const bundle = readDesignTokens(tokens.files)
  if (bundle.collections.length === 0)
    throw new DesignSystemError('invalid-tokens', bundle.issues.map((i) => i.file).join(', '))
  const plan = planTokenImport(
    target.graph,
    bundle,
    defaultTokenImportOptions(target.graph, bundle)
  )
  target.importDesignTokens(plan)
  const collection = target.graph
    .getLiveCollections()
    .find((candidate) => candidate.name === tokens.name)
  if (!collection) throw new DesignSystemError('invalid-tokens', 'the collection was not created')
  return {
    collectionId: collection.id,
    collection: collection.name,
    added: plan.counts.added,
    updated: plan.counts.updated,
    skipped: plan.counts.skipped
  }
}
