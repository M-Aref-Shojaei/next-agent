import { describe, expect, test } from 'bun:test'

import type { DirectionsSession } from '@/app/directions/orchestrate'
import { documentDirections } from '@/app/directions/state'
import { scopedStoreFactory } from '@/app/editor/session/scope'
import type { PrototypeSession } from '@/app/prototype/orchestrate'
import { documentPrototype } from '@/app/prototype/state'

const createStore = scopedStoreFactory(() => ({ dispose: () => undefined }))

function directionsSession(cancelled: string[]): DirectionsSession {
  return {
    directions: [],
    cancel: async () => undefined,
    cancelAll: async () => {
      cancelled.push('directions')
    },
    settled: Promise.resolve()
  }
}

function prototypeSession(cancelled: string[]): PrototypeSession {
  return {
    state: {} as PrototypeSession['state'],
    cancel: async () => {
      cancelled.push('prototype')
    },
    settled: Promise.resolve()
  }
}

describe("a document's Open Design runs", () => {
  test('are cancelled when the document closes', () => {
    const store = createStore()
    const cancelled: string[] = []
    documentDirections(store).session.value = directionsSession(cancelled)
    documentPrototype(store).session.value = prototypeSession(cancelled)

    expect(cancelled).toEqual([])
    store.dispose()
    expect(cancelled.sort()).toEqual(['directions', 'prototype'])
  })

  test('cancel the session current at close, not the first one', () => {
    const store = createStore()
    const first: string[] = []
    const second: string[] = []
    const doc = documentDirections(store)
    doc.session.value = directionsSession(first)
    doc.session.value = directionsSession(second)
    store.dispose()
    expect(first).toEqual([])
    expect(second).toEqual(['directions'])
  })

  test('a document with no run closes without error', () => {
    const store = createStore()
    documentDirections(store)
    documentPrototype(store)
    expect(() => store.dispose()).not.toThrow()
  })
})
