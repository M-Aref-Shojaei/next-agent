import { onScopeDispose, shallowRef, type Ref, type ShallowRef } from 'vue'

import type { ScopedStore } from '@/app/editor/session/scope'

import type { PrototypeRun, PrototypeSession } from './orchestrate'
import type { ScreenSeed } from './screens'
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
 * opening it again shows where it is. Each document keeps its own, as each workspace does,
 * and closing the document cancels the run.
 */
export interface DocumentPrototype {
  open: Ref<boolean>
  seed: ShallowRef<PrototypeSeed | null>
  /** The canvas's own screens the prototype links, in place of screens the agent designs. */
  screens: ShallowRef<ScreenSeed | null>
  run: ShallowRef<PrototypeRun | null>
  session: ShallowRef<PrototypeSession | null>
  /** What the player shows: the finished run's prototype, or one opened from a file. */
  prototype: ShallowRef<Prototype | null>
  importing: ShallowRef<PrototypeImport>
}

const documents = new WeakMap<ScopedStore, DocumentPrototype>()

export function documentPrototype(store: ScopedStore): DocumentPrototype {
  let found = documents.get(store)
  if (!found) {
    found = {
      open: shallowRef(false),
      seed: shallowRef<PrototypeSeed | null>(null),
      screens: shallowRef<ScreenSeed | null>(null),
      run: shallowRef<PrototypeRun | null>(null),
      session: shallowRef<PrototypeSession | null>(null),
      prototype: shallowRef<Prototype | null>(null),
      importing: shallowRef<PrototypeImport>({ state: 'idle' })
    }
    documents.set(store, found)
    const doc = found
    // A closed document's run has nobody to show it: stop it on the daemon too.
    store.runInScope(() => onScopeDispose(() => void doc.session.value?.cancel()))
  }
  return found
}

/** Whether a document's prototype panel is open. */
export function prototypePanelOpen(store: ScopedStore): Ref<boolean> {
  return documentPrototype(store).open
}
