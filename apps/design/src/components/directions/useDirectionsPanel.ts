import { useIntervalFn } from '@vueuse/core'
import { computed, onMounted, shallowRef, watch } from 'vue'

import { errorMessage } from '@open-pencil/std/errors'
import { SECOND_MS } from '@open-pencil/std/timing'
import { useMessages } from '@open-pencil/vue/i18n'

import { selectedDesignSystem } from '@/app/design-system/selection'
import {
  createOpenDesignClient,
  type OpenDesignAgent,
  type OpenDesignClient
} from '@/app/directions/client'
import { useDirectionsForm } from '@/app/directions/form'
import { importDirectionToCanvas } from '@/app/directions/import'
import {
  startDirections,
  type DirectionState,
  type DirectionsSession
} from '@/app/directions/orchestrate'
import {
  openDesignServerStatus,
  restartOpenDesignServer,
  type OpenDesignServerStatus
} from '@/app/directions/server'
import { documentDirections } from '@/app/directions/state'
import type { EditorStore } from '@/app/editor/active-store'
import { createTauriFetch } from '@/app/tauri/http'
import { IS_TAURI } from '@/constants'

/** How often the panel asks whether a starting server is ready. */
const SERVER_POLL_MS = 2 * SECOND_MS
/** Open Design's default local runtime on this machine; others fail without their sign-in. */
const PREFERRED_AGENT = 'hermes'
/** The hosted runtime, which needs an account the app does not set up. */
const HOSTED_AGENT = 'amr'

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
  const server = shallowRef<OpenDesignServerStatus>({ state: 'starting', logPath: '' })
  const agents = shallowRef<OpenDesignAgent[]>([])
  const agentsError = shallowRef<string | null>(null)
  const form = useDirectionsForm(messages)

  // A status poll that finds the same server keeps the client, and the agents it loaded.
  const client = shallowRef<OpenDesignClient | null>(null)
  watch(server, (next) => {
    const current = client.value
    if (next.state !== 'ready') client.value = null
    else if (current?.connection.url !== next.url || current.connection.token !== next.token)
      client.value = createOpenDesignClient(
        { url: next.url, token: next.token },
        // A page on tauri:// is cross-origin to the daemon; the native fetch is not held to CORS.
        { fetch: IS_TAURI ? createTauriFetch() : undefined }
      )
  })
  const running = computed(() =>
    doc.directions.value.some(
      (direction) => ACTIVE.has(direction.phase) || direction.critique.state === 'scoring'
    )
  )
  const agentOptions = computed(() =>
    agents.value
      .filter((agent) => agent.available && agent.id !== HOSTED_AGENT)
      .map((agent) => ({ value: agent.id, label: agent.name }))
  )

  async function loadAgents() {
    const current = client.value
    if (!current) return
    try {
      agents.value = await current.listAgents()
      agentsError.value = null
      const options = agentOptions.value
      if (!options.some((option) => option.value === form.agentId.value)) {
        form.agentId.value =
          options.find((option) => option.value === PREFERRED_AGENT)?.value ??
          options.at(0)?.value ??
          ''
      }
    } catch (failure) {
      agentsError.value = errorMessage(failure)
    }
  }

  const poll = useIntervalFn(() => void refreshServer(), SERVER_POLL_MS, { immediate: false })
  async function refreshServer() {
    server.value = await openDesignServerStatus()
    if (server.value.state === 'starting') poll.resume()
    else poll.pause()
  }
  watch(client, (next) => {
    if (next) void loadAgents()
  })
  async function retryServer() {
    try {
      await restartOpenDesignServer()
    } catch (failure) {
      server.value = { state: 'failed', error: errorMessage(failure), logPath: '' }
      return
    }
    await refreshServer()
  }
  onMounted(() => void refreshServer())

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
    importDirection
  }
}
