import { shallowRef, type Ref, type ShallowRef } from 'vue'

import type { EditorStore } from '@/app/editor/active-store'

import type { SelectedDesignSystem } from './types'

const selections = new WeakMap<EditorStore, ShallowRef<SelectedDesignSystem | null>>()
const panels = new WeakMap<EditorStore, Ref<boolean>>()

/**
 * The design system a document works with, for the Design system panel and for panels that read
 * it, such as the AI directions. Each document keeps its own, as each workspace does.
 */
export function selectedDesignSystem(store: EditorStore): ShallowRef<SelectedDesignSystem | null> {
  let selection = selections.get(store)
  if (!selection) {
    selection = shallowRef<SelectedDesignSystem | null>(null)
    selections.set(store, selection)
  }
  return selection
}

/** The brand id, or the scanned folder's name, of a document's design system; null when none. */
export function selectedDesignSystemId(store: EditorStore): string | null {
  return selectedDesignSystem(store).value?.id ?? null
}

/** The `DESIGN.md` text of a document's design system, for a prompt; null when none is chosen. */
export function selectedDesignSystemMarkdown(store: EditorStore): string | null {
  return selectedDesignSystem(store).value?.designMd ?? null
}

/** Whether a document's Design system panel is open. */
export function designSystemPanelOpen(store: EditorStore): Ref<boolean> {
  let open = panels.get(store)
  if (!open) {
    open = shallowRef(false)
    panels.set(store, open)
  }
  return open
}
