import { shallowRef, type Ref, type ShallowRef } from 'vue'

import type { EditorStore } from '@/app/editor/active-store'

import type { PrototypeRun, PrototypeSession } from './orchestrate'
import type { Prototype } from './types'

/** A page a prototype takes its look from: where it came from, and its HTML. */
export interface PrototypeSeed {
  label: string
  html: string
  brief: string
}

/** The prototype's import into the document: running, done with its frame count, or failed. */
export type PrototypeImport =
  | { state: 'idle' }
  | { state: 'importing' }
  | { state: 'imported'; frames: number }
  | { state: 'failed'; detail: string }

/**
 * A document's prototype, which outlives the panel: closing it leaves the run going, and
 * opening it again shows where it is. Each document keeps its own, as each workspace does.
 */
export interface DocumentPrototype {
  open: Ref<boolean>
  seed: ShallowRef<PrototypeSeed | null>
  run: ShallowRef<PrototypeRun | null>
  session: ShallowRef<PrototypeSession | null>
  /** What the player shows: the finished run's prototype, or one opened from a file. */
  prototype: ShallowRef<Prototype | null>
  importing: ShallowRef<PrototypeImport>
}

const documents = new WeakMap<EditorStore, DocumentPrototype>()

export function documentPrototype(store: EditorStore): DocumentPrototype {
  let found = documents.get(store)
  if (!found) {
    found = {
      open: shallowRef(false),
      seed: shallowRef<PrototypeSeed | null>(null),
      run: shallowRef<PrototypeRun | null>(null),
      session: shallowRef<PrototypeSession | null>(null),
      prototype: shallowRef<Prototype | null>(null),
      importing: shallowRef<PrototypeImport>({ state: 'idle' })
    }
    documents.set(store, found)
  }
  return found
}

/** Whether a document's prototype panel is open. */
export function prototypePanelOpen(store: EditorStore): Ref<boolean> {
  return documentPrototype(store).open
}
