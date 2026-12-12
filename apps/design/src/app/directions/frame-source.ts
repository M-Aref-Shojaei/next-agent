import { convertFileSrc, invoke } from '@tauri-apps/api/core'
import { onScopeDispose, shallowRef, watch, type Ref } from 'vue'

import { errorMessage } from '@open-pencil/std/errors'

import { isTauri } from '@/app/tauri/env'

/** The scheme the desktop app serves previews on (`desktop/src/preview.rs`). */
export const PREVIEW_SCHEME = 'odpreview'

/** What an iframe binds: `src` in the desktop app, `srcdoc` in a browser. */
export interface PreviewSource {
  src: string | undefined
  srcdoc: string | undefined
}

/** How a preview reaches the desktop app; injectable for tests. */
export interface PreviewHost {
  put: (html: string) => Promise<string>
  drop: (id: string) => Promise<unknown>
  url: (id: string) => string
}

const tauriHost: PreviewHost = {
  put: (html) => invoke<string>('preview_put', { html }),
  drop: (id) => invoke('preview_drop', { id }),
  url: (id) => convertFileSrc(id, PREVIEW_SCHEME)
}

/**
 * The frame source for a preview document. A `srcdoc` frame takes the editor's policy as well as
 * its own, and the packaged app's policy allows no inline script, so the desktop app frames the
 * document from an origin of its own whose response names only the preview's policy. A browser
 * (and `make design-web`) keeps `srcdoc`. Each document the frame stops showing is dropped.
 */
export function usePreviewSource(
  doc: () => string,
  host: PreviewHost | null = isTauri() ? tauriHost : null
): Ref<PreviewSource> {
  const source = shallowRef<PreviewSource>({ src: undefined, srcdoc: undefined })
  if (!host) {
    watch(
      doc,
      (html) => {
        source.value = { src: undefined, srcdoc: html || undefined }
      },
      { immediate: true }
    )
    return source
  }
  let generation = 0
  let shown: string | null = null
  const release = (id: string | null) => {
    if (id) void host.drop(id).catch(() => undefined)
  }
  watch(
    doc,
    async (html) => {
      const mine = ++generation
      if (!html) {
        release(shown)
        shown = null
        source.value = { src: undefined, srcdoc: undefined }
        return
      }
      let id: string
      try {
        id = await host.put(html)
      } catch (error) {
        // Fall back to `srcdoc`: the page shows, though a packaged app's policy stops its scripts.
        console.warn('Preview origin refused the page; showing it inline:', errorMessage(error))
        if (mine !== generation) return
        release(shown)
        shown = null
        source.value = { src: undefined, srcdoc: html }
        return
      }
      if (mine !== generation) {
        release(id)
        return
      }
      release(shown)
      shown = id
      source.value = { src: host.url(id), srcdoc: undefined }
    },
    { immediate: true }
  )
  onScopeDispose(() => {
    generation++
    release(shown)
    shown = null
  })
  return source
}
