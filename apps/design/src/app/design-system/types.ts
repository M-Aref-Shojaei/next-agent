import type { DesignTokenSourceFile } from '@open-pencil/core/io/formats/design-tokens'

/** A custom property that did not become a token, and why. */
export interface SkippedToken {
  name: string
  reason: 'unsupported-value' | 'unresolved-reference'
}

/** A design system as W3C token files the importer reads, one per mode. */
export interface DesignSystemTokens {
  /** The collection the tokens are imported into. */
  name: string
  files: DesignTokenSourceFile[]
  tokenCount: number
  skipped: SkippedToken[]
}

/** Where a design system the person chose came from. */
export type DesignSystemOrigin = 'brand' | 'project'

/**
 * The design system a document works with, as other panels read it: a brand's id or a scanned
 * project's name, and its `DESIGN.md` text for a prompt.
 */
export interface SelectedDesignSystem {
  origin: DesignSystemOrigin
  /** The brand's folder name, or the scanned folder's name. */
  id: string
  /** The name of the collection it was loaded into. */
  name: string
  /** The system's `DESIGN.md`, which a prompt composes. */
  designMd: string
  tokenCount: number
}
