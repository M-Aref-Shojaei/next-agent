import { computed, shallowRef, watch } from 'vue'

import { errorMessage } from '@open-pencil/std/errors'
import { useMessages } from '@open-pencil/vue/i18n'

import { selectedDesignSystem } from '@/app/design-system/selection'
import { useOpenDesignConnection } from '@/app/directions/connection'
import type { EditorStore } from '@/app/editor/active-store'
import { PrototypeArchiveError } from '@/app/prototype/archive'
import { bundlePrototype } from '@/app/prototype/bundle'
import { usePrototypeForm } from '@/app/prototype/form'
import { importScreensToCanvas } from '@/app/prototype/import'
import { startPrototype, type PrototypePhase } from '@/app/prototype/orchestrate'
import { openPrototypeFile, savePrototype } from '@/app/prototype/save'
import { exportScreens, ScreensError } from '@/app/prototype/screens'
import { documentPrototype } from '@/app/prototype/state'

/** The width a phone screen lays out at on the canvas. */
const PHONE_WIDTH = 390

const ARCHIVE_ERRORS = {
  unreadable: 'archiveUnreadable',
  'too-large': 'archiveTooLarge',
  'no-page': 'archiveNoPage'
} as const

const SCREENS_ERRORS = {
  none: 'screensNone',
  'too-many': 'screensTooMany',
  empty: 'screensEmpty',
  'too-large': 'screensTooLarge'
} as const

const ACTIVE: ReadonlySet<PrototypePhase> = new Set(['starting', 'running', 'finishing'])

/**
 * The prototype panel: the Open Design server's state, the request form, the document's
 * prototype run, and what is done with a finished prototype: import its screens to the canvas,
 * save it, or open a saved one. The prototype lives with the document, so closing the panel
 * leaves the run going.
 */
export function usePrototypePanel(store: EditorStore) {
  const messages = useMessages('prototype')
  const doc = documentPrototype(store)
  const system = selectedDesignSystem(store)
  const form = usePrototypeForm(useMessages('directions'))
  const { server, client, agentOptions, agentsError, retryServer } = useOpenDesignConnection(
    form.agentId,
    () => void doc.session.value?.cancel()
  )
  const running = computed(() => ACTIVE.has(doc.run.value?.phase ?? 'done'))

  // A direction chosen as the look puts its brief in the form.
  watch(
    () => doc.seed.value,
    (seed) => {
      if (seed?.brief.trim() && !form.brief.value.trim()) form.brief.value = seed.brief
    },
    { immediate: true }
  )

  const make = form.handleSubmit((values) => {
    const current = client.value
    if (!current || running.value) return
    void doc.session.value?.cancel()
    doc.importing.value = { state: 'idle' }
    let session: ReturnType<typeof startPrototype> | null = null
    session = startPrototype(
      current,
      {
        brief: values.brief,
        platform: values.platform,
        agentId: values.agentId,
        designMd: system.value?.designMd ?? null,
        seedHtml: doc.seed.value?.html ?? null,
        screens: doc.screens.value
      },
      (state) => {
        // A cancelled earlier session may still report; only the current one counts.
        if (doc.session.value !== session) return
        doc.run.value = state
        if (state.prototype) doc.prototype.value = state.prototype
      }
    )
    doc.session.value = session
    doc.run.value = session.state
  })

  async function importScreens() {
    const prototype = doc.prototype.value
    if (!prototype || doc.importing.value.state === 'importing') return
    doc.importing.value = { state: 'importing' }
    try {
      const screens = bundlePrototype(prototype).screens.map(({ title, html }) => ({ title, html }))
      const { frameIds } = await importScreensToCanvas(
        store,
        screens,
        prototype.title,
        prototype.platform === 'mobile' ? PHONE_WIDTH : null
      )
      doc.importing.value = { state: 'imported', frames: frameIds.length }
    } catch (failure) {
      doc.importing.value = { state: 'failed', detail: errorMessage(failure) }
    }
  }

  const screensError = shallowRef<string | null>(null)
  const screensLoading = shallowRef(false)
  // A new selection is a new try, so an earlier refusal no longer applies.
  watch(
    () => [...store.state.selectedIds].join(','),
    () => (screensError.value = null)
  )

  /**
   * Takes the selected layers, in the order they were selected, as the prototype's screens:
   * their own look, which the agent links. The first is where the prototype starts.
   */
  async function useSelectedScreens() {
    if (screensLoading.value) return
    screensError.value = null
    screensLoading.value = true
    try {
      const picked = await exportScreens(store.graph, [...store.state.selectedIds])
      doc.screens.value = picked
      doc.seed.value = null
      if (!form.brief.value.trim()) {
        form.brief.value = messages.value.screensBrief({
          names: picked.screens.map((screen) => screen.name).join(', ')
        })
      }
    } catch (failure) {
      screensError.value =
        failure instanceof ScreensError
          ? messages.value[SCREENS_ERRORS[failure.code]]
          : errorMessage(failure)
    } finally {
      screensLoading.value = false
    }
  }

  const fileError = shallowRef<string | null>(null)
  const saveError = shallowRef<string | null>(null)
  const saved = shallowRef(false)

  async function save() {
    const prototype = doc.prototype.value
    if (!prototype) return
    saveError.value = null
    try {
      saved.value = await savePrototype(store, prototype)
    } catch (failure) {
      saved.value = false
      saveError.value = errorMessage(failure)
    }
  }

  async function openFile(file: File) {
    fileError.value = null
    try {
      doc.prototype.value = await openPrototypeFile(file)
      doc.importing.value = { state: 'idle' }
      saved.value = false
    } catch (failure) {
      fileError.value =
        failure instanceof PrototypeArchiveError
          ? messages.value[ARCHIVE_ERRORS[failure.code]]
          : errorMessage(failure)
    }
  }

  return {
    messages,
    server,
    agentOptions,
    agentsError,
    form,
    system,
    seed: doc.seed,
    screens: doc.screens,
    screensError,
    screensLoading,
    hasSelection: computed(() => store.state.selectedIds.size > 0),
    run: doc.run,
    prototype: doc.prototype,
    importing: doc.importing,
    running,
    saved,
    saveError,
    fileError,
    retryServer,
    make,
    cancel: () => doc.session.value?.cancel(),
    importScreens,
    useSelectedScreens,
    save,
    openFile
  }
}
