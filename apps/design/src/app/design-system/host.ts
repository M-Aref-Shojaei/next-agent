import { invoke } from '@tauri-apps/api/core'
import * as v from 'valibot'

import { IS_TAURI } from '@open-pencil/core/constants'

import { DesignSystemError, type DesignSystemErrorCode } from './errors'

const scannedProjectSchema = v.object({
  name: v.string(),
  designMd: v.string(),
  tokensCss: v.string()
})
const brandInfoSchema = v.object({
  id: v.string(),
  name: v.string(),
  category: v.nullish(v.string())
})
const brandSystemSchema = v.object({
  ...brandInfoSchema.entries,
  designMd: v.string(),
  tokensCss: v.nullish(v.string())
})

export type ScannedProject = v.InferOutput<typeof scannedProjectSchema>
export type BrandInfo = v.InferOutput<typeof brandInfoSchema>
export type BrandSystem = v.InferOutput<typeof brandSystemSchema>

/** What the desktop app does for the panel: pick and build a project, and read the brand catalog. */
export interface DesignSystemHost {
  /** Asks for a project folder and builds its system; rejects with `no-folder` when none is picked. */
  scanProject(): Promise<ScannedProject>
  listBrands(): Promise<BrandInfo[]>
  readBrand(id: string): Promise<BrandSystem>
}

const HOST_CODES: ReadonlySet<string> = new Set<DesignSystemErrorCode>([
  'no-folder',
  'no-css',
  'builder-missing',
  'builder-failed',
  'brand-not-found',
  'unavailable'
])

/**
 * A failure the desktop command sent: a code, then the detail, as `DesignSystemError` in
 * `desktop/src/design_system/mod.rs` writes it. Anything else is an unavailable host.
 */
export function hostError(failure: unknown): DesignSystemError {
  if (failure instanceof DesignSystemError) return failure
  let text = ''
  if (typeof failure === 'string') text = failure
  else if (failure instanceof Error) text = failure.message
  const match = /^([a-z-]+)(?:: ([\s\S]*))?$/.exec(text)
  const code = match?.[1]
  if (code && HOST_CODES.has(code))
    return new DesignSystemError(code as DesignSystemErrorCode, match[2])
  return new DesignSystemError('unavailable', text || undefined)
}

async function call<Output>(
  schema: v.GenericSchema<unknown, Output>,
  command: string,
  args?: Record<string, unknown>
): Promise<Output> {
  if (!IS_TAURI) throw new DesignSystemError('unavailable', 'desktop only')
  try {
    return v.parse(schema, await invoke<unknown>(command, args))
  } catch (failure) {
    throw hostError(failure)
  }
}

/** The desktop app's commands (`desktop/src/design_system`). */
export const tauriDesignSystemHost: DesignSystemHost = {
  scanProject: () => call(scannedProjectSchema, 'design_system_scan'),
  listBrands: () => call(v.array(brandInfoSchema), 'design_system_brands'),
  readBrand: (id) => call(brandSystemSchema, 'design_system_brand', { id })
}
