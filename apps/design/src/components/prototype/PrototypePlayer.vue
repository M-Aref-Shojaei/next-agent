<script setup lang="ts">
import { useElementSize, useEventListener } from '@vueuse/core'
import { computed, shallowRef, useTemplateRef, watch } from 'vue'

import { useMessages } from '@open-pencil/vue/i18n'

import { PREVIEW_SANDBOX } from '@/app/directions/preview'
import { usePreviewSource } from '@/app/directions/frame-source'
import { bundlePrototype, resolveFileName } from '@/app/prototype/bundle'
import {
  back,
  canBack,
  canForward,
  createNavigation,
  currentScreen,
  forward,
  restart,
  screenFromMessage,
  visit
} from '@/app/prototype/navigation'
import type { Prototype } from '@/app/prototype/types'
import IconButton from '@/components/ui/button/IconButton.vue'
import AppSelect from '@/components/ui/select/AppSelect.vue'

const { prototype, fillHeight = false } = defineProps<{
  prototype: Prototype
  /** Fit the frame to the height of the space too, as the large view has. */
  fillHeight?: boolean
}>()

const messages = useMessages('prototype')

/** What each platform's pages lay out at, before the frame scales them to fit. */
const VIEWPORTS = {
  mobile: { width: 390, height: 844 },
  web: { width: 1280, height: 800 }
} as const
/** The phone's bezel around its screen. */
const BEZEL = 12

const bundle = computed(() => bundlePrototype(prototype))
const known = computed(() => new Set(bundle.value.screens.map((screen) => screen.name)))
const nav = shallowRef(createNavigation(bundle.value.entry))
watch(bundle, (next) => {
  nav.value = createNavigation(next.entry)
})
const screen = computed(() =>
  bundle.value.screens.find((candidate) => candidate.name === currentScreen(nav.value))
)
const preview = usePreviewSource(() => screen.value?.srcdoc ?? '')
const screenOptions = computed(() =>
  bundle.value.screens.map((candidate) => ({ value: candidate.name, label: candidate.title }))
)

const frame = useTemplateRef<HTMLIFrameElement>('frame')
useEventListener(window, 'message', (event: MessageEvent) => {
  // Only the player's own frame; what it sends is a request for one of the prototype's screens.
  if (event.source !== frame.value?.contentWindow) return
  const next = screenFromMessage(event.data, known.value, (href) =>
    resolveFileName(currentScreen(nav.value), href, known.value)
  )
  if (next) nav.value = visit(nav.value, next)
})

const viewport = computed(() => VIEWPORTS[prototype.platform])
const bezel = computed(() => (prototype.platform === 'mobile' ? BEZEL : 0))
const outer = computed(() => ({
  width: viewport.value.width + bezel.value * 2,
  height: viewport.value.height + bezel.value * 2
}))
const stage = useTemplateRef<HTMLElement>('stage')
const { width: stageWidth, height: stageHeight } = useElementSize(stage)
const scale = computed(() => {
  const byWidth = stageWidth.value > 0 ? stageWidth.value / outer.value.width : 1
  const byHeight =
    fillHeight && stageHeight.value > 0 ? stageHeight.value / outer.value.height : Infinity
  return Math.min(1, byWidth, byHeight)
})
</script>

<template>
  <section
    class="flex min-h-0 flex-col gap-2"
    :class="fillHeight ? 'size-full' : ''"
    :aria-label="messages.playerLabel({ title: prototype.title })"
    data-test-id="prototype-player"
    :data-platform="prototype.platform"
  >
    <div class="flex shrink-0 items-center gap-1">
      <IconButton
        :label="messages.back"
        :disabled="!canBack(nav)"
        data-test-id="prototype-back"
        @click="nav = back(nav)"
      >
        <icon-lucide-arrow-left class="size-3.5" data-direction="reading" />
      </IconButton>
      <IconButton
        :label="messages.forward"
        :disabled="!canForward(nav)"
        data-test-id="prototype-forward"
        @click="nav = forward(nav)"
      >
        <icon-lucide-arrow-right class="size-3.5" data-direction="reading" />
      </IconButton>
      <IconButton
        :label="messages.restart"
        data-test-id="prototype-restart"
        @click="nav = restart(nav)"
      >
        <icon-lucide-rotate-ccw class="size-3.5" />
      </IconButton>
      <AppSelect
        class="min-w-0 flex-1"
        :model-value="currentScreen(nav)"
        :options="screenOptions"
        :label="messages.screens"
        size="sm"
        data-test-id="prototype-screens"
        @update:model-value="(name: string) => (nav = visit(nav, name))"
      />
    </div>

    <div ref="stage" class="flex min-h-0 flex-1 justify-center">
      <div
        class="relative shrink-0"
        :style="{ width: `${outer.width * scale}px`, height: `${outer.height * scale}px` }"
      >
        <div
          class="absolute inset-s-0 top-0 origin-top-left bg-black"
          :class="prototype.platform === 'mobile' ? 'rounded-[3.25rem]' : 'rounded'"
          :style="{
            width: `${outer.width}px`,
            height: `${outer.height}px`,
            padding: `${bezel}px`,
            transform: `scale(${scale})`
          }"
          data-test-id="prototype-frame"
        >
          <iframe
            ref="frame"
            :aria-label="screen?.title ?? prototype.title"
            :src="preview.src"
            :srcdoc="preview.srcdoc"
            :sandbox="PREVIEW_SANDBOX"
            referrerpolicy="no-referrer"
            class="size-full border-0 bg-white"
            :class="prototype.platform === 'mobile' ? 'rounded-[2.5rem]' : 'rounded-sm'"
            data-test-id="prototype-iframe"
          />
        </div>
      </div>
    </div>
  </section>
</template>
