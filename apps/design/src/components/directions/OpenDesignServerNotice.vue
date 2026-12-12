<script setup lang="ts">
import { computed } from 'vue'

import { useMessages } from '@open-pencil/vue/i18n'

import type { OpenDesignServerStatus } from '@/app/directions/server'
import AppButton from '@/components/ui/button/AppButton.vue'
import AppAlert from '@/components/ui/feedback/AppAlert.vue'
import AppAlertDetails from '@/components/ui/feedback/AppAlertDetails.vue'

const { server } = defineProps<{ server: OpenDesignServerStatus }>()
const emit = defineEmits<{ retry: [] }>()

const messages = useMessages('directions')
const logPath = computed(() =>
  server.state === 'failed' || server.state === 'starting' ? server.logPath : ''
)
</script>

<template>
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
    v-if="server.state !== 'ready' && server.state !== 'starting'"
    size="sm"
    variant="outline"
    class="self-start"
    @click="emit('retry')"
  >
    {{ messages.retry }}
  </AppButton>
</template>
