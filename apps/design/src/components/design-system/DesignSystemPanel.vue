<script setup lang="ts">
import { computed, onMounted } from 'vue'

import { IS_TAURI } from '@open-pencil/core/constants'
import { focusStyles } from '@open-pencil/theme'
import { useMessages } from '@open-pencil/vue/i18n'

import type { DesignSystemErrorCode } from '@/app/design-system/errors'
import { designSystemPanelOpen } from '@/app/design-system/selection'
import { useEditorStore } from '@/app/editor/active-store'
import { openVariablesDialog } from '@/app/editor/tokens/dialog'
import AppButton from '@/components/ui/button/AppButton.vue'
import IconButton from '@/components/ui/button/IconButton.vue'
import AppAlert from '@/components/ui/feedback/AppAlert.vue'
import AppAlertDetails from '@/components/ui/feedback/AppAlertDetails.vue'
import AppPlaceholder from '@/components/ui/feedback/AppPlaceholder.vue'
import AppInput from '@/components/ui/input/AppInput.vue'

import { useDesignSystemPanel } from './useDesignSystemPanel'

const store = useEditorStore()
const messages = useMessages('design-system')
const open = designSystemPanelOpen(store)
const panel = useDesignSystemPanel(store)
const { busy, error, result, selection, filteredBrands, query } = panel

const ERROR_MESSAGES: Record<DesignSystemErrorCode, keyof typeof messages.value> = {
  'no-folder': 'errorUnavailable',
  'no-css': 'errorNoCss',
  'no-tokens': 'errorNoTokens',
  'builder-failed': 'errorBuilderFailed',
  'builder-missing': 'errorBuilderMissing',
  unavailable: 'errorUnavailable',
  'brand-not-found': 'errorBrandNotFound',
  'invalid-tokens': 'errorInvalid'
}
const errorText = computed(() => {
  const code = error.value?.code
  const text = code ? messages.value[ERROR_MESSAGES[code]] : undefined
  return typeof text === 'string' ? text : ''
})
/** The builder's own words, after the code: the part that says what went wrong in the project. */
const errorDetail = computed(() => error.value?.message.replace(/^[a-z-]+:?\s*/, '') ?? '')

onMounted(() => {
  if (IS_TAURI) void panel.loadBrands()
})
</script>

<template>
  <section
    data-test-id="design-system-panel"
    :aria-label="messages.title"
    class="flex min-h-0 flex-1 flex-col overflow-hidden"
  >
    <header class="flex shrink-0 items-center gap-1 border-b border-border px-2 py-1.5">
      <h2 class="min-w-0 flex-1 truncate text-xs font-semibold text-surface">
        {{ messages.title }}
      </h2>
      <IconButton :label="messages.close" data-test-id="design-system-close" @click="open = false">
        <icon-lucide-x class="size-3.5" />
      </IconButton>
    </header>

    <div class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-2">
      <AppAlert
        v-if="error"
        tone="error"
        :heading="messages.errorTitle"
        :description="errorText"
        data-test-id="design-system-error"
      >
        <template v-if="errorDetail" #details>
          <AppAlertDetails :label="messages.errorDetails" :detail="errorDetail" />
        </template>
      </AppAlert>

      <div
        v-if="selection"
        data-test-id="design-system-current"
        class="flex flex-col gap-1.5 rounded border border-border p-2"
      >
        <h3 class="text-2xs font-semibold text-muted">{{ messages.currentTitle }}</h3>
        <p class="flex items-center gap-1.5 text-xs text-surface">
          <icon-lucide-swatch-book class="size-3.5 shrink-0" />
          <span class="min-w-0 truncate" data-test-id="design-system-current-name">
            {{ selection.name }}
          </span>
          <span class="shrink-0 text-3xs text-muted">
            {{ selection.origin === 'brand' ? messages.originBrand : messages.originProject }}
          </span>
        </p>
        <p v-if="result" class="text-2xs text-muted" data-test-id="design-system-summary">
          {{
            messages.loadedSummary({
              collection: result.load.collection,
              count: selection.tokenCount
            })
          }}
          <template v-if="result.skipped.length > 0">
            · {{ messages.skippedSummary({ count: result.skipped.length }) }}
          </template>
        </p>
        <AppButton
          size="sm"
          variant="outline"
          class="self-start"
          data-test-id="design-system-open-variables"
          @click="openVariablesDialog(store)"
        >
          <icon-lucide-variable class="size-3.5" />
          {{ messages.openVariables }}
        </AppButton>
      </div>
      <p v-else-if="IS_TAURI" class="text-xs text-muted" data-test-id="design-system-empty">
        {{ messages.empty }}
      </p>

      <p v-if="!IS_TAURI" class="text-xs text-muted" data-test-id="design-system-desktop-only">
        {{ messages.desktopOnly }}
      </p>

      <section class="flex flex-col gap-1.5">
        <h3 class="text-2xs font-semibold text-muted">{{ messages.scanTitle }}</h3>
        <p class="text-2xs text-muted">{{ messages.scanDescription }}</p>
        <AppButton
          size="sm"
          variant="outline"
          class="self-start"
          data-test-id="design-system-scan"
          :disabled="!IS_TAURI || busy !== null"
          :loading="busy?.kind === 'scan'"
          @click="panel.scan()"
        >
          <icon-lucide-folder-search class="size-3.5" />
          {{ busy?.kind === 'scan' ? messages.scanning : messages.scanAction }}
        </AppButton>
      </section>

      <section v-if="IS_TAURI" class="flex min-h-0 flex-col gap-1.5">
        <h3 class="text-2xs font-semibold text-muted">{{ messages.brandsTitle }}</h3>
        <AppInput
          v-model="query"
          type="search"
          size="sm"
          data-test-id="design-system-search"
          :placeholder="messages.searchBrands"
          :aria-label="messages.searchBrands"
        />
        <p v-if="panel.brandsLoading.value" class="text-2xs text-muted">
          {{ messages.loadingBrands }}
        </p>
        <AppPlaceholder
          v-else-if="panel.brandsLoaded.value && filteredBrands.length === 0 && !error"
          size="compact"
          :fill="false"
          :label="messages.noBrands"
        />
        <ul v-else class="flex flex-col gap-0.5" data-test-id="design-system-brands">
          <li v-for="brand in filteredBrands" :key="brand.id">
            <button
              type="button"
              :class="[
                'flex w-full items-center gap-2 rounded px-1.5 py-1 text-start text-xs text-surface hover:bg-hover disabled:opacity-50',
                focusStyles.ring
              ]"
              data-test-id="design-system-brand"
              :data-brand-id="brand.id"
              :aria-label="messages.useBrand({ brand: brand.name })"
              :aria-busy="busy?.kind === 'brand' && busy.id === brand.id"
              :aria-current="selection?.origin === 'brand' && selection.id === brand.id"
              :disabled="busy !== null"
              @click="panel.chooseBrand(brand.id)"
            >
              <span class="min-w-0 flex-1 truncate">{{ brand.name }}</span>
              <span v-if="brand.category" class="shrink-0 truncate text-3xs text-muted">
                {{ brand.category }}
              </span>
            </button>
          </li>
        </ul>
      </section>
    </div>
  </section>
</template>
