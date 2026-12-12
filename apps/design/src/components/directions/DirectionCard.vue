<script setup lang="ts">
import { computed, ref } from 'vue'

import { useMessages } from '@open-pencil/vue/i18n'

import type { DirectionErrorCode, DirectionState } from '@/app/directions/orchestrate'
import { PREVIEW_SANDBOX, previewDocument } from '@/app/directions/preview'
import { usePreviewSource } from '@/app/directions/frame-source'
import { CRITIQUE_DIMENSIONS, type CritiqueDimension, type Posture } from '@/app/directions/prompts'
import type { DirectionImport } from '@/app/directions/state'
import AppButton from '@/components/ui/button/AppButton.vue'
import AppDialog from '@/components/ui/dialog/AppDialog.vue'
import AppAlertDetails from '@/components/ui/feedback/AppAlertDetails.vue'

const { direction, importState = null } = defineProps<{
  direction: DirectionState
  importState?: DirectionImport | null
}>()
const emit = defineEmits<{ cancel: []; import: [pageName: string]; prototype: [] }>()

const messages = useMessages('directions')
const prototypeMessages = useMessages('prototype')
const large = ref(false)

/** Previews lay the page out at a desktop width and scale it down to the card. */
const PREVIEW_WIDTH = 1280
const PREVIEW_HEIGHT = 800
const THUMBNAIL_SCALE = 0.2

const POSTURE_LABELS: Record<Posture, keyof typeof messages.value> = {
  minimal: 'postureMinimal',
  bold: 'postureBold',
  editorial: 'postureEditorial',
  playful: 'posturePlayful',
  corporate: 'postureCorporate'
}
const SCORE_LABELS: Record<CritiqueDimension, keyof typeof messages.value> = {
  philosophy: 'scorePhilosophy',
  hierarchy: 'scoreHierarchy',
  detail: 'scoreDetail',
  functionality: 'scoreFunctionality',
  innovation: 'scoreInnovation'
}
const ERROR_LABELS: Record<DirectionErrorCode, keyof typeof messages.value> = {
  unreachable: 'errorUnreachable',
  http: 'errorHttp',
  timeout: 'errorTimeout',
  'invalid-response': 'errorInvalidResponse',
  'stream-lost': 'errorStreamLost',
  'run-failed': 'errorRunFailed',
  'no-html': 'errorNoHtml',
  unknown: 'errorUnknown'
}

function text(key: keyof typeof messages.value): string {
  const value = messages.value[key]
  return typeof value === 'string' ? value : ''
}

const postureLabel = computed(() => text(POSTURE_LABELS[direction.posture]))
const title = computed(() => messages.value.previewTitle({ posture: postureLabel.value }))
const active = computed(() => ['starting', 'running', 'finishing'].includes(direction.phase))
const preview = usePreviewSource(() => (direction.html ? previewDocument(direction.html) : ''))

const phaseText = computed(() => {
  switch (direction.phase) {
    case 'starting':
      return messages.value.phaseStarting
    case 'running':
      return messages.value.phaseRunning({ events: direction.events })
    case 'finishing':
      return messages.value.phaseFinishing
    case 'done': {
      const seconds = Math.round(((direction.finishedAt ?? 0) - direction.startedAt) / 1000)
      return messages.value.phaseDone({ seconds })
    }
    case 'failed':
      return messages.value.phaseFailed
    case 'canceled':
      return messages.value.phaseCanceled
  }
  return ''
})
/** What a screen reader hears: each phase once, not every event of a running agent. */
const announcement = computed(() => (direction.phase === 'running' ? '' : phaseText.value))

const scores = computed(() => {
  const critique = direction.critique
  if (critique.state !== 'scored') return []
  return CRITIQUE_DIMENSIONS.map((dimension) => ({
    dimension,
    label: text(SCORE_LABELS[dimension]),
    value: critique.scores[dimension]
  }))
})
</script>

<template>
  <article
    data-test-id="direction-card"
    :data-posture="direction.posture"
    :data-phase="direction.phase"
    :aria-label="title"
    :aria-busy="active"
    class="flex flex-col gap-1.5 rounded border border-border p-2"
  >
    <header class="flex items-center gap-1.5">
      <h3 class="min-w-0 flex-1 truncate text-xs font-semibold text-surface">{{ postureLabel }}</h3>
      <span class="shrink-0 text-2xs text-muted" aria-hidden="true">{{ phaseText }}</span>
      <span class="sr-only" role="status">{{ announcement }}</span>
    </header>

    <div
      class="relative w-full overflow-hidden rounded border border-border bg-canvas"
      :style="{ aspectRatio: `${PREVIEW_WIDTH} / ${PREVIEW_HEIGHT}` }"
    >
      <iframe
        v-if="direction.html"
        aria-hidden="true"
        :src="preview.src"
        :srcdoc="preview.srcdoc"
        :sandbox="PREVIEW_SANDBOX"
        referrerpolicy="no-referrer"
        loading="lazy"
        tabindex="-1"
        class="pointer-events-none absolute inset-s-0 top-0 origin-top-left border-0 bg-white"
        :style="{
          width: `${PREVIEW_WIDTH}px`,
          height: `${PREVIEW_HEIGHT}px`,
          transform: `scale(${THUMBNAIL_SCALE})`
        }"
      />
      <div v-else class="flex size-full items-center justify-center p-2 text-2xs text-muted">
        <icon-lucide-loader-2 v-if="active" class="size-4 animate-spin" />
        <span v-else-if="direction.error">{{ text(ERROR_LABELS[direction.error.code]) }}</span>
      </div>
    </div>

    <AppAlertDetails
      v-if="direction.error"
      :label="messages.errorDetails"
      :detail="direction.error.detail"
    />

    <ul v-if="scores.length > 0" class="grid grid-cols-5 gap-1" data-test-id="direction-scores">
      <li
        v-for="score in scores"
        :key="score.dimension"
        class="flex flex-col items-center rounded bg-hover px-0.5 py-1"
      >
        <span class="text-xs font-semibold text-surface tabular-nums" dir="ltr">
          {{ score.value }}
        </span>
        <span class="w-full truncate text-center text-3xs text-muted">{{ score.label }}</span>
      </li>
    </ul>
    <p
      v-else-if="direction.phase === 'done'"
      class="text-2xs text-muted"
      data-test-id="direction-score-state"
    >
      {{ direction.critique.state === 'scoring' ? messages.scoring : messages.notScored }}
    </p>
    <p v-if="direction.lint" class="text-2xs text-muted">
      {{ messages.lintSummary({ blocking: direction.lint.blocking, total: direction.lint.total }) }}
    </p>

    <div class="flex flex-wrap gap-1">
      <AppButton
        v-if="active"
        size="xs"
        variant="outline"
        data-test-id="direction-cancel"
        @click="emit('cancel')"
      >
        {{ messages.cancel }}
      </AppButton>
      <template v-if="direction.html">
        <AppButton size="xs" variant="outline" data-test-id="direction-open" @click="large = true">
          <icon-lucide-maximize-2 class="size-3" />
          {{ messages.openLarge }}
        </AppButton>
        <AppButton
          size="xs"
          variant="solid"
          data-test-id="direction-import"
          :loading="importState?.state === 'importing'"
          @click="emit('import', title)"
        >
          <icon-lucide-layers class="size-3" />
          {{ importState?.state === 'importing' ? messages.importing : messages.importToCanvas }}
        </AppButton>
        <AppButton
          size="xs"
          variant="outline"
          data-test-id="direction-prototype"
          @click="emit('prototype')"
        >
          <icon-lucide-smartphone class="size-3" />
          {{ prototypeMessages.fromDirection }}
        </AppButton>
      </template>
    </div>
    <p
      v-if="importState?.state === 'imported'"
      class="text-2xs text-muted"
      role="status"
      data-test-id="direction-imported"
    >
      {{ messages.imported({ count: importState.nodeCount }) }}
    </p>
    <template v-else-if="importState?.state === 'failed'">
      <p class="text-2xs text-error" role="alert">{{ messages.importFailed }}</p>
      <AppAlertDetails :label="messages.errorDetails" :detail="importState.detail" />
    </template>

    <AppDialog
      v-if="direction.html"
      v-model:open="large"
      :heading="title"
      :close-label="messages.closeLarge"
      size="screen"
      height="tall"
    >
      <iframe
        :aria-label="title"
        :src="preview.src"
        :srcdoc="preview.srcdoc"
        :sandbox="PREVIEW_SANDBOX"
        referrerpolicy="no-referrer"
        class="size-full min-h-[60vh] rounded border-0 bg-white"
      />
    </AppDialog>
  </article>
</template>
