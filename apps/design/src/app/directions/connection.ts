import { useIntervalFn } from '@vueuse/core'
import { computed, onMounted, shallowRef, watch, type Ref } from 'vue'

import { errorMessage } from '@open-pencil/std/errors'
import { SECOND_MS } from '@open-pencil/std/timing'

import { createTauriFetch } from '@/app/tauri/http'
import { IS_TAURI } from '@/constants'

import {
  HOSTED_AGENT_ID,
  createOpenDesignClient,
  type OpenDesignAgent,
  type OpenDesignClient
} from './client'
import {
  openDesignServerStatus,
  restartOpenDesignServer,
  type OpenDesignServerStatus
} from './server'

/** How often a panel asks whether a starting server is ready. */
const SERVER_POLL_MS = 2 * SECOND_MS
/** Open Design's default local runtime on this machine; others fail without their sign-in. */
const PREFERRED_AGENT = 'hermes'

/**
 * The Open Design server a panel works with: its state, a client once it is ready, and the
 * agents it reports. `agentId` holds the agent the panel's form picked; it moves to the default
 * one when the picked agent is not among the available ones. `onClientGone` runs when the client
 * runs were started with is replaced or dropped, as Retry restarts the server: those runs are
 * then lost, so the panel cancels them.
 */
export function useOpenDesignConnection(agentId: Ref<string>, onClientGone?: () => void) {
  const server = shallowRef<OpenDesignServerStatus>({ state: 'starting', logPath: '' })
  const agents = shallowRef<OpenDesignAgent[]>([])
  const agentsError = shallowRef<string | null>(null)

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
  const agentOptions = computed(() =>
    agents.value
      .filter((agent) => agent.available && agent.id !== HOSTED_AGENT_ID)
      .map((agent) => ({ value: agent.id, label: agent.name }))
  )

  async function loadAgents() {
    const current = client.value
    if (!current) return
    try {
      agents.value = await current.listAgents()
      agentsError.value = null
      const options = agentOptions.value
      if (!options.some((option) => option.value === agentId.value)) {
        agentId.value =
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
  watch(client, (next, previous) => {
    if (previous && previous !== next) onClientGone?.()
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

  return { server, client, agentOptions, agentsError, retryServer }
}
