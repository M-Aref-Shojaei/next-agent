/** Why a design system could not be loaded; the panel shows one message per code. */
export type DesignSystemErrorCode =
  | 'no-folder'
  | 'no-css'
  | 'no-tokens'
  | 'builder-failed'
  | 'builder-missing'
  | 'unavailable'
  | 'brand-not-found'
  | 'invalid-tokens'

export class DesignSystemError extends Error {
  readonly code: DesignSystemErrorCode

  constructor(code: DesignSystemErrorCode, detail?: string) {
    super(detail ? `${code}: ${detail}` : code)
    this.name = 'DesignSystemError'
    this.code = code
  }
}
