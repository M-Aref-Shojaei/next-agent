import { shallowRef, type Ref, type ShallowRef } from 'vue'

import type { EditorStore } from '@/app/editor/active-store'

import type { DirectionState, DirectionsSession } from './orchestrate'

/** A direction's import into the document: running, done with its layer count, or failed. */
export type DirectionImport =
  | { state: 'importing' }
  | { state: 'imported'; nodeCount: number }
  | { state: 'failed'; detail: string }

/**
 * A document's directions, which outlive the panel: closing it leaves the runs going, and
 * opening it again shows where they are. Each document keeps its own, as each workspace does.
 */
export interface DocumentDirections {
  open: Ref<boolean>
  directions: ShallowRef<readonly DirectionState[]>
  session: ShallowRef<DirectionsSession | null>
  imports: ShallowRef<Readonly<Record<number, DirectionImport>>>
}

const documents = new WeakMap<EditorStore, DocumentDirections>()

export function documentDirections(store: EditorStore): DocumentDirections {
  let found = documents.get(store)
  if (!found) {
    found = {
      open: shallowRef(false),
      directions: shallowRef<readonly DirectionState[]>([]),
      session: shallowRef<DirectionsSession | null>(null),
      imports: shallowRef<Readonly<Record<number, DirectionImport>>>({})
    }
    documents.set(store, found)
  }
  return found
}

/** Whether a document's AI directions panel is open. */
export function directionsPanelOpen(store: EditorStore): Ref<boolean> {
  return documentDirections(store).open
}
