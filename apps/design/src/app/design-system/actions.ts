import { cssToDesignTokens } from './convert'
import { designMdToDesignTokens } from './design-md'
import { DesignSystemError } from './errors'
import type { DesignSystemHost } from './host'
import { loadDesignSystem, type DesignSystemLoad, type DesignSystemTarget } from './load'
import type { DesignSystemTokens, SelectedDesignSystem, SkippedToken } from './types'

/** What choosing a design system did. */
export interface DesignSystemResult {
  selection: SelectedDesignSystem
  load: DesignSystemLoad
  /** Properties the converter could not write as tokens. */
  skipped: SkippedToken[]
}

async function load(
  target: DesignSystemTarget,
  tokens: DesignSystemTokens,
  selection: Omit<SelectedDesignSystem, 'name' | 'tokenCount'>
): Promise<DesignSystemResult> {
  const loaded = await loadDesignSystem(target, tokens)
  return {
    selection: { ...selection, name: tokens.name, tokenCount: tokens.tokenCount },
    load: loaded,
    skipped: tokens.skipped
  }
}

/**
 * Builds the design system of a project folder the person picks, and loads its `tokens.css` into
 * the document as a collection named after the folder.
 *
 * @throws DesignSystemError `no-folder`, `no-css`, `builder-failed`, `builder-missing`,
 *   `no-tokens` when the builder found CSS but nothing that converts.
 */
export async function scanProjectIntoDocument(
  host: DesignSystemHost,
  target: DesignSystemTarget
): Promise<DesignSystemResult> {
  const scanned = await host.scanProject()
  if (!scanned.tokensCss.trim()) throw new DesignSystemError('no-css')
  const tokens = cssToDesignTokens(scanned.tokensCss, scanned.name)
  return load(target, tokens, { origin: 'project', id: scanned.name, designMd: scanned.designMd })
}

/**
 * Loads a brand system of the catalog into the document: its compiled `tokens.css` when it ships
 * one, otherwise what its `DESIGN.md` lists.
 *
 * @throws DesignSystemError `brand-not-found`, `unavailable` without the catalog, `no-tokens`.
 */
export async function loadBrandIntoDocument(
  host: DesignSystemHost,
  target: DesignSystemTarget,
  id: string
): Promise<DesignSystemResult> {
  const brand = await host.readBrand(id)
  let tokens: DesignSystemTokens | undefined
  if (brand.tokensCss) {
    try {
      tokens = cssToDesignTokens(brand.tokensCss, brand.name)
    } catch (error) {
      if (!(error instanceof DesignSystemError) || error.code !== 'no-tokens') throw error
    }
  }
  tokens ??= designMdToDesignTokens(brand.designMd, brand.name)
  return load(target, tokens, { origin: 'brand', id: brand.id, designMd: brand.designMd })
}
