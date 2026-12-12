<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'

import { useMessages } from '@open-pencil/vue/i18n'

import { useEditorStore } from '@/app/editor/active-store'
import type { PrototypeErrorCode, PrototypeRun } from '@/app/prototype/orchestrate'
import { prototypePanelOpen } from '@/app/prototype/state'
import { PROTOTYPE_PLATFORMS } from '@/app/prototype/types'
import OpenDesignServerNotice from '@/components/directions/OpenDesignServerNotice.vue'
import AppButton from '@/components/ui/button/AppButton.vue'
import IconButton from '@/components/ui/button/IconButton.vue'
import AppDialog from '@/components/ui/dialog/AppDialog.vue'
import AppAlertDetails from '@/components/ui/feedback/AppAlertDetails.vue'
import AppFormField from '@/components/ui/input/AppFormField.vue'
import AppTextarea from '@/components/ui/input/AppTextarea.vue'
import AppSelect from '@/components/ui/select/AppSelect.vue'
import SegmentedControl from '@/components/ui/select/SegmentedControl.vue'

import PrototypePlayer from './PrototypePlayer.vue'
import { usePrototypePanel } from './usePrototypePanel'

const store = useEditorStore()
const open = prototypePanelOpen(store)
const panel = usePrototypePanel(store)
const { messages, server, form, system, seed, screens, run, prototype, importing, running } = panel
const { brief, platform, agentId, errors } = form
const directions = useMessages('directions')

const ready = computed(() => server.value.state === 'ready')
const large = ref(false)
const picker = useTemplateRef<HTMLInputElement>('picker')

const platformOptions = computed(() =>
  PROTOTYPE_PLATFORMS.map((value) => ({
    value,
    label: value === 'mobile' ? messages.value.platformMobile : messages.value.platformWeb
  }))
)

const ERROR_LABELS: Record<PrototypeErrorCode, keyof typeof directions.value> = {
  unreachable: 'errorUnreachable',
  http: 'errorHttp',
  timeout: 'errorTimeout',
  'invalid-response': 'errorInvalidResponse',
  'stream-lost': 'errorStreamLost',
  'run-failed': 'errorRunFailed',
  'no-html': 'errorNoHtml',
  unknown: 'errorUnknown'
}

function errorText(code: PrototypeErrorCode): string {
  const value = directions.value[ERROR_LABELS[code]]
  return typeof value === 'string' ? value : ''
}

function phaseText(state: PrototypeRun): string {
  switch (state.phase) {
    case 'starting':
      return messages.value.phaseStarting
    case 'running':
      return messages.value.phaseRunning({ events: state.events })
    case 'finishing':
      return messages.value.phaseFinishing
    case 'done':
      return messages.value.phaseDone({
        seconds: Math.round(((state.finishedAt ?? 0) - state.startedAt) / 1000)
      })
    case 'failed':
      return messages.value.phaseFailed
    case 'canceled':
      return messages.value.phaseCanceled
  }
}

/** What a screen reader hears: each phase once, not every event of a running agent. */
const announcement = computed(() =>
  run.value && run.value.phase !== 'running' ? phaseText(run.value) : ''
)

function pickFile(event: Event) {
  const input = event.target as HTMLInputElement
  const [file] = input.files ?? []
  input.value = ''
  if (file) void panel.openFile(file)
}
</script>

<template>
  <section
    data-test-id="prototype-panel"
    :aria-label="messages.title"
    class="flex min-h-0 flex-1 flex-col overflow-hidden"
  >
    <header class="flex shrink-0 items-center gap-1 border-b border-border px-2 py-1.5">
      <h2 class="min-w-0 flex-1 truncate text-xs font-semibold text-surface">
        {{ messages.title }}
      </h2>
      <IconButton :label="messages.close" data-test-id="prototype-close" @click="open = false">
        <icon-lucide-x class="size-3.5" />
      </IconButton>
    </header>

    <div class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-2">
      <OpenDesignServerNotice :server="server" @retry="panel.retryServer()" />

      <form
        v-if="ready"
        class="flex flex-col gap-2"
        data-test-id="prototype-form"
        novalidate
        @submit.prevent="panel.make"
      >
        <AppFormField
          v-slot="{ id, invalid, describedBy }"
          :label="directions.briefLabel"
          :error="errors.brief"
        >
          <AppTextarea
            :id="id"
            v-model="brief"
            :rows="4"
            :placeholder="messages.briefPlaceholder"
            :aria-invalid="invalid"
            :aria-describedby="describedBy"
            data-test-id="prototype-brief"
          />
        </AppFormField>
        <div class="flex items-end gap-2">
          <AppFormField :label="messages.platformLabel" :label-for="false">
            <SegmentedControl
              v-model="platform"
              :options="platformOptions"
              :label="messages.platformLabel"
            />
          </AppFormField>
          <AppFormField
            class="min-w-0 flex-1"
            :label="directions.agentLabel"
            :label-for="false"
            :error="errors.agentId ?? panel.agentsError.value"
          >
            <AppSelect
              v-model="agentId"
              :options="panel.agentOptions.value"
              :label="directions.agentLabel"
              :placeholder="directions.noAgents"
              size="sm"
              data-test-id="prototype-agent"
            />
          </AppFormField>
        </div>
        <p class="text-2xs text-muted" data-test-id="prototype-system">
          {{ system ? messages.usesSystem({ name: system.name }) : messages.noSystem }}
        </p>
        <div class="flex flex-col gap-1" data-test-id="prototype-screens">
          <p v-if="screens" class="flex items-center gap-1 text-2xs text-muted">
            <span class="min-w-0 flex-1 truncate">
              {{ messages.screensChosen({ count: screens.screens.length }) }}
            </span>
            <AppButton
              size="xs"
              variant="outline"
              data-test-id="prototype-screens-clear"
              @click="screens = null"
            >
              {{ messages.seedClear }}
            </AppButton>
          </p>
          <AppButton
            v-else
            size="xs"
            variant="outline"
            class="self-start"
            :disabled="!panel.hasSelection.value"
            :loading="panel.screensLoading.value"
            aria-describedby="prototype-screens-hint"
            data-test-id="prototype-screens-use"
            @click="panel.useSelectedScreens()"
          >
            <icon-lucide-layers class="size-3" />
            {{ messages.screensUse }}
          </AppButton>
          <p v-if="!screens" id="prototype-screens-hint" class="text-2xs text-muted">
            {{ panel.hasSelection.value ? messages.screensHint : messages.screensNone }}
          </p>
          <p
            v-if="panel.screensError.value"
            class="text-2xs text-error"
            role="alert"
            data-test-id="prototype-screens-error"
          >
            {{ panel.screensError.value }}
          </p>
        </div>
        <p
          v-if="seed && !screens"
          class="flex items-center gap-1 text-2xs text-muted"
          data-test-id="prototype-seed"
        >
          <span class="min-w-0 flex-1 truncate">{{ messages.seedFrom({ name: seed.label }) }}</span>
          <AppButton
            size="xs"
            variant="outline"
            data-test-id="prototype-seed-clear"
            @click="seed = null"
          >
            {{ messages.seedClear }}
          </AppButton>
        </p>
        <div class="flex gap-1">
          <AppButton
            type="submit"
            size="sm"
            variant="solid"
            :loading="running"
            data-test-id="prototype-make"
          >
            <icon-lucide-smartphone class="size-3.5" />
            {{ messages.make }}
          </AppButton>
          <AppButton
            v-if="running"
            size="sm"
            variant="outline"
            data-test-id="prototype-cancel"
            @click="panel.cancel()"
          >
            {{ messages.cancel }}
          </AppButton>
        </div>
      </form>

      <div class="flex flex-col gap-1">
        <input
          ref="picker"
          type="file"
          accept=".zip,application/zip"
          class="sr-only"
          tabindex="-1"
          aria-hidden="true"
          data-test-id="prototype-file"
          @change="pickFile"
        />
        <AppButton
          size="sm"
          variant="outline"
          class="self-start"
          data-test-id="prototype-open"
          @click="picker?.click()"
        >
          <icon-lucide-folder-open class="size-3.5" />
          {{ messages.openSaved }}
        </AppButton>
        <p v-if="panel.fileError.value" class="text-2xs text-error" role="alert">
          {{ panel.fileError.value }}
        </p>
      </div>

      <template v-if="run">
        <p class="flex items-center gap-1.5 text-2xs text-muted" data-test-id="prototype-phase">
          <icon-lucide-loader-2 v-if="running" class="size-3 animate-spin" />
          <span aria-hidden="true">{{ phaseText(run) }}</span>
          <span class="sr-only" role="status">{{ announcement }}</span>
        </p>
        <template v-if="run.error">
          <p class="text-2xs text-error" role="alert">{{ errorText(run.error.code) }}</p>
          <AppAlertDetails :label="directions.errorDetails" :detail="run.error.detail" />
        </template>
      </template>

      <template v-if="prototype">
        <PrototypePlayer :prototype="prototype" />
        <div class="flex flex-wrap gap-1">
          <AppButton
            size="xs"
            variant="outline"
            data-test-id="prototype-open-large"
            @click="large = true"
          >
            <icon-lucide-maximize-2 class="size-3" />
            {{ messages.openLarge }}
          </AppButton>
          <AppButton
            size="xs"
            variant="solid"
            data-test-id="prototype-import"
            :loading="importing.state === 'importing'"
            @click="panel.importScreens()"
          >
            <icon-lucide-layers class="size-3" />
            {{ importing.state === 'importing' ? messages.importing : messages.importScreens }}
          </AppButton>
          <AppButton
            size="xs"
            variant="outline"
            data-test-id="prototype-save"
            @click="panel.save()"
          >
            <icon-lucide-download class="size-3" />
            {{ messages.save }}
          </AppButton>
        </div>
        <p
          v-if="importing.state === 'imported'"
          class="text-2xs text-muted"
          role="status"
          data-test-id="prototype-imported"
        >
          {{ messages.imported({ count: importing.frames }) }}
        </p>
        <template v-else-if="importing.state === 'failed'">
          <p class="text-2xs text-error" role="alert">{{ messages.importFailed }}</p>
          <AppAlertDetails :label="directions.errorDetails" :detail="importing.detail" />
        </template>
        <p v-if="panel.saved.value" class="text-2xs text-muted" role="status">
          {{ messages.saved }}
        </p>
        <template v-if="panel.saveError.value">
          <p class="text-2xs text-error" role="alert">{{ messages.saveFailed }}</p>
          <AppAlertDetails :label="directions.errorDetails" :detail="panel.saveError.value" />
        </template>
      </template>
      <p v-else-if="!run" class="text-xs text-muted">{{ messages.empty }}</p>

      <AppDialog
        v-if="prototype"
        v-model:open="large"
        :heading="prototype.title"
        :close-label="messages.closeLarge"
        size="screen"
        height="tall"
      >
        <PrototypePlayer :prototype="prototype" fill-height />
      </AppDialog>
    </div>
  </section>
</template>
