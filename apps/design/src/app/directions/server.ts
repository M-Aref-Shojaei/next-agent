import { invoke } from '@tauri-apps/api/core'
import * as v from 'valibot'

import { IS_TAURI } from '@open-pencil/core/constants'
import { errorMessage } from '@open-pencil/std/errors'

const serverStatusSchema = v.variant('state', [
  v.object({ state: v.literal('off') }),
  v.object({ state: v.literal('starting'), logPath: v.string() }),
  v.object({
    state: v.literal('ready'),
    url: v.string(),
    token: v.string(),
    logPath: v.string()
  }),
  v.object({ state: v.literal('failed'), error: v.string(), logPath: v.string() })
])

/**
 * The Open Design server the desktop app starts with itself (`desktop/src/open_design.rs`), or,
 * in a browser, one started by hand and named by `VITE_OPEN_DESIGN_URL` (`unconfigured`
 * without it). The dev server forwards
 * `OPEN_DESIGN_DEV_PATH` there (`vite/server.ts`), since the server takes no cross-origin calls.
 */
export type OpenDesignServerStatus =
  | v.InferOutput<typeof serverStatusSchema>
  | { state: 'unconfigured' }

/** Matches `OPEN_DESIGN_DEV_PATH` in `vite/server.ts`. */
const OPEN_DESIGN_DEV_PATH = '/open-design'

export async function openDesignServerStatus(): Promise<OpenDesignServerStatus> {
  if (!IS_TAURI) {
    if (!import.meta.env.VITE_OPEN_DESIGN_URL) return { state: 'unconfigured' }
    return {
      state: 'ready',
      url: new URL(OPEN_DESIGN_DEV_PATH, window.location.origin).href,
      // The dev server's proxy adds the token (`OPEN_DESIGN_TOKEN`), so the page never holds it.
      token: '',
      logPath: ''
    }
  }
  try {
    return v.parse(serverStatusSchema, await invoke<unknown>('open_design_server'))
  } catch (failure) {
    return { state: 'failed', error: errorMessage(failure), logPath: '' }
  }
}

/** Starts the desktop app's server again; in a browser, the server is started by hand. */
export async function restartOpenDesignServer(): Promise<void> {
  if (IS_TAURI) await invoke('restart_open_design_server')
}
