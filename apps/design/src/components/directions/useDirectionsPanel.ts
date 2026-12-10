import { computed } from 'vue'

import { errorMessage } from '@open-pencil/std/errors'
import { useMessages } from '@open-pencil/vue/i18n'

import { selectedDesignSystem } from '@/app/design-system/selection'
import { useOpenDesignConnection } from '@/app/directions/connection'
import { useDirectionsForm } from '@/app/directions/form'
import { importDirectionToCanvas } from '@/app/directions/import'
import {
  startDirections,
  type DirectionState,
  type DirectionsSession
} from '@/app/directions/orchestrate'
import type { Posture } from '@/app/directions/prompts'
import { documentDirections } from '@/app/directions/state'
import type { EditorStore } from '@/app/editor/active-store'
import { documentPrototype } from '@/app/prototype/state'

const POSTURE_LABELS = {
  minimal: 'postureMinimal',
  bold: 'postureBold',
  editorial: 'postureEditorial',
  playful: 'posturePlayful',
  corporate: 'postureCorporate'
} as const satisfies Record<Posture, keyof ReturnType<typeof useMessages<'directions'>>['value']>

const ACTIVE: ReadonlySet<DirectionState['phase']> = new Set(['starting', 'running', 'finishing'])

/**
 * The AI directions panel: the Open Design server's state, its agents, the request form, and the
 * document's directions with their imports. The directions live with the document, so closing
 * the panel leaves them running.
 */
export function useDirectionsPanel(store: EditorStore) {
  const messages = useMessages('directions')
  const doc = documentDirections(store)
  const system = selectedDesignSystem(store)
  const form = useDirectionsForm(messages)
  const { server, client, agentOptions, agentsError, retryServer } = useOpenDesignConnection(
    form.agentId,
    () => void doc.session.value?.cancelAll()
  )
  const running = computed(() =>
    doc.directions.value.some(
      (direction) => ACTIVE.has(direction.phase) || direction.critique.state === 'scoring'
    )
  )

  function setDirection(index: number, state: DirectionState) {
    const next = [...doc.directions.value]
    next[index] = state
    doc.directions.value = next
  }

  const generate = form.handleSubmit((values) => {
    const current = client.value
    if (!current || running.value) return
    doc.imports.value = {}
    // A finished session may still lint or score; it stops, and its late news is dropped.
    void doc.session.value?.cancelAll()
    let session: DirectionsSession | null = null
    session = startDirections(
      current,
      {
        brief: values.brief,
        count: Number(values.count),
        agentId: values.agentId,
        designMd: system.value?.designMd ?? null,
        critique: values.critique
      },
      (index, state) => {
        if (session && doc.session.value === session) setDirection(index, state)
      }
    )
    doc.session.value = session
    doc.directions.value = [...session.directions]
  })

  function setImport(index: number, state: (typeof doc.imports.value)[number]) {
    doc.imports.value = { ...doc.imports.value, [index]: state }
  }

  async function importDirection(index: number, pageName: string) {
    const html = doc.directions.value[index]?.html
    if (!html || doc.imports.value[index]?.state === 'importing') return
    setImport(index, { state: 'importing' })
    try {
      const { nodeCount } = await importDirectionToCanvas(store, html, pageName)
      setImport(index, { state: 'imported', nodeCount })
    } catch (failure) {
      setImport(index, { state: 'failed', detail: errorMessage(failure) })
    }
  }

  /** Opens the prototype panel with this direction's page as the look to keep. */
  function makePrototype(index: number) {
    const direction = doc.directions.value.at(index)
    if (!direction?.html) return
    const prototype = documentPrototype(store)
    prototype.seed.value = {
      label: messages.value[POSTURE_LABELS[direction.posture]],
      html: direction.html,
      brief: form.brief.value
    }
    prototype.open.value = true
  }

  return {
    messages,
    server,
    agentOptions,
    agentsError,
    form,
    system,
    directions: doc.directions,
    imports: doc.imports,
    running,
    retryServer,
    generate,
    cancel: (index: number) => doc.session.value?.cancel(index),
    cancelAll: () => doc.session.value?.cancelAll(),
    importDirection,
    makePrototype
  }
}
