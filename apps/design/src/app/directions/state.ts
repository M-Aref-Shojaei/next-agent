import { onScopeDispose, shallowRef, type Ref, type ShallowRef } from 'vue'

import type { ScopedStore } from '@/app/editor/session/scope'

import type { DirectionState, DirectionsSession } from './orchestrate'

/** A direction's import into the document: running, done with its layer count, or failed. */
export type DirectionImport =
  | { state: 'importing' }
  | { state: 'imported'; nodeCount: number }
  | { state: 'failed'; detail: string }

/**
 * A document's directions, which outlive the panel: closing it leaves the runs going, and
 * opening it again shows where they are. Each document keeps its own, as each workspace does,
 * and closing the document cancels them.
 */
export interface DocumentDirections {
  open: Ref<boolean>
  directions: ShallowRef<readonly DirectionState[]>
  session: ShallowRef<DirectionsSession | null>
  imports: ShallowRef<Readonly<Record<number, DirectionImport>>>
}

const documents = new WeakMap<ScopedStore, DocumentDirections>()

export function documentDirections(store: ScopedStore): DocumentDirections {
  let found = documents.get(store)
  if (!found) {
    found = {
      open: shallowRef(false),
      directions: shallowRef<readonly DirectionState[]>([]),
      session: shallowRef<DirectionsSession | null>(null),
      imports: shallowRef<Readonly<Record<number, DirectionImport>>>({})
    }
    documents.set(store, found)
    const doc = found
    // A closed document's runs have nobody to show them: stop them on the daemon too.
    store.runInScope(() => onScopeDispose(() => void doc.session.value?.cancelAll()))
  }
  return found
}

/** Whether a document's AI directions panel is open. */
export function directionsPanelOpen(store: ScopedStore): Ref<boolean> {
  return documentDirections(store).open
}
