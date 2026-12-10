<script setup lang="ts">
import { computed, useId } from 'vue'

import { DIRECTION_COUNTS } from '@/app/directions/form'
import { directionsPanelOpen } from '@/app/directions/state'
import { useEditorStore } from '@/app/editor/active-store'
import AppButton from '@/components/ui/button/AppButton.vue'
import IconButton from '@/components/ui/button/IconButton.vue'
import AppAlert from '@/components/ui/feedback/AppAlert.vue'
import AppAlertDetails from '@/components/ui/feedback/AppAlertDetails.vue'
import AppFormField from '@/components/ui/input/AppFormField.vue'
import AppTextarea from '@/components/ui/input/AppTextarea.vue'
import AppSelect from '@/components/ui/select/AppSelect.vue'
import SegmentedControl from '@/components/ui/select/SegmentedControl.vue'
import AppCheckbox from '@/components/ui/toggle/AppCheckbox.vue'

import DirectionCard from './DirectionCard.vue'
import { useDirectionsPanel } from './useDirectionsPanel'

const store = useEditorStore()
const open = directionsPanelOpen(store)
const panel = useDirectionsPanel(store)
const { messages, server, form, system, directions, imports, running } = panel
const { brief, count, agentId, critique, errors } = form

const scoreLabelId = useId()
const countOptions = DIRECTION_COUNTS.map((value) => ({ value, label: value }))
const ready = computed(() => server.value.state === 'ready')
const logPath = computed(() =>
  server.value.state === 'failed' || server.value.state === 'starting' ? server.value.logPath : ''
)
</script>

<template>
  <section
    data-test-id="directions-panel"
    :aria-label="messages.title"
    class="flex min-h-0 flex-1 flex-col overflow-hidden"
  >
    <header class="flex shrink-0 items-center gap-1 border-b border-border px-2 py-1.5">
      <h2 class="min-w-0 flex-1 truncate text-xs font-semibold text-surface">
        {{ messages.title }}
      </h2>
      <IconButton :label="messages.close" data-test-id="directions-close" @click="open = false">
        <icon-lucide-x class="size-3.5" />
      </IconButton>
    </header>

    <div class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-2">
      <p
        v-if="server.state === 'starting'"
        class="flex items-center gap-1.5 text-2xs text-muted"
        role="status"
        data-test-id="directions-server-starting"
      >
        <icon-lucide-loader-2 class="size-3 animate-spin" />
        {{ messages.serverStarting }}
      </p>
      <AppAlert
        v-else-if="server.state === 'failed'"
        tone="error"
        :heading="messages.serverFailed"
        :description="logPath ? messages.serverLog({ path: logPath }) : ''"
        data-test-id="directions-server-failed"
      >
        <template #details>
          <AppAlertDetails :label="messages.errorDetails" :detail="server.error" />
        </template>
      </AppAlert>
      <p v-else-if="server.state === 'off'" class="text-xs text-muted">{{ messages.serverOff }}</p>
      <p v-else-if="server.state === 'unconfigured'" class="text-xs text-muted">
        {{ messages.serverUnconfigured }}
      </p>
      <AppButton
        v-if="!ready && server.state !== 'starting'"
        size="sm"
        variant="outline"
        class="self-start"
        @click="panel.retryServer()"
      >
        {{ messages.retry }}
      </AppButton>

      <form
        v-if="ready"
        class="flex flex-col gap-2"
        data-test-id="directions-form"
        novalidate
        @submit.prevent="panel.generate"
      >
        <AppFormField
          v-slot="{ id, invalid, describedBy }"
          :label="messages.briefLabel"
          :error="errors.brief"
        >
          <AppTextarea
            :id="id"
            v-model="brief"
            :rows="4"
            :placeholder="messages.briefPlaceholder"
            :aria-invalid="invalid"
            :aria-describedby="describedBy"
            data-test-id="directions-brief"
          />
        </AppFormField>
        <div class="flex items-end gap-2">
          <AppFormField :label="messages.countLabel" :label-for="false">
            <SegmentedControl
              v-model="count"
              :options="countOptions"
              :label="messages.countLabel"
            />
          </AppFormField>
          <AppFormField
            class="min-w-0 flex-1"
            :label="messages.agentLabel"
            :label-for="false"
            :error="errors.agentId ?? panel.agentsError.value"
          >
            <AppSelect
              v-model="agentId"
              :options="panel.agentOptions.value"
              :label="messages.agentLabel"
              :placeholder="messages.noAgents"
              size="sm"
              data-test-id="directions-agent"
            />
          </AppFormField>
        </div>
        <label class="flex items-center gap-1.5 text-xs text-surface">
          <AppCheckbox v-model="critique" :ariaLabelledby="scoreLabelId" />
          <span :id="scoreLabelId">{{ messages.scoreLabel }}</span>
        </label>
        <p class="text-2xs text-muted" data-test-id="directions-system">
          {{ system ? messages.usesSystem({ name: system.name }) : messages.noSystem }}
        </p>
        <div class="flex gap-1">
          <AppButton
            type="submit"
            size="sm"
            variant="solid"
            :loading="running"
            data-test-id="directions-generate"
          >
            <icon-lucide-sparkles class="size-3.5" />
            {{ messages.generate }}
          </AppButton>
          <AppButton
            v-if="running"
            size="sm"
            variant="outline"
            data-test-id="directions-cancel-all"
            @click="panel.cancelAll()"
          >
            {{ messages.cancelAll }}
          </AppButton>
        </div>
      </form>

      <p v-if="ready && directions.length === 0" class="text-xs text-muted">
        {{ messages.empty }}
      </p>
      <div
        v-if="directions.length > 0"
        class="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-2"
        data-test-id="directions-cards"
      >
        <DirectionCard
          v-for="(direction, index) in directions"
          :key="direction.posture"
          :direction="direction"
          :import-state="imports[index] ?? null"
          @cancel="panel.cancel(index)"
          @import="(pageName) => panel.importDirection(index, pageName)"
        />
      </div>
    </div>
  </section>
</template>
