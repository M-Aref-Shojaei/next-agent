import { computed, ref, shallowRef } from 'vue'

import {
  loadBrandIntoDocument,
  scanProjectIntoDocument,
  type DesignSystemResult
} from '@/app/design-system/actions'
import { DesignSystemError } from '@/app/design-system/errors'
import {
  tauriDesignSystemHost,
  type BrandInfo,
  type DesignSystemHost
} from '@/app/design-system/host'
import { selectedDesignSystem } from '@/app/design-system/selection'
import type { EditorStore } from '@/app/editor/active-store'

/** What the panel is waiting for: the folder scan, or one brand. */
export type DesignSystemBusy = { kind: 'scan' } | { kind: 'brand'; id: string }

/**
 * The Design system panel's state: the brand catalog, the search over it, the system in use, and
 * the one load in flight. A load that fails leaves the document as it was.
 */
export function useDesignSystemPanel(
  store: EditorStore,
  host: DesignSystemHost = tauriDesignSystemHost
) {
  const brands = shallowRef<BrandInfo[]>([])
  const brandsLoaded = ref(false)
  const brandsLoading = ref(false)
  const query = ref('')
  const busy = shallowRef<DesignSystemBusy | null>(null)
  const error = shallowRef<DesignSystemError | null>(null)
  const result = shallowRef<DesignSystemResult | null>(null)
  const selection = selectedDesignSystem(store)

  const filteredBrands = computed(() => {
    const needle = query.value.trim().toLowerCase()
    if (!needle) return brands.value
    return brands.value.filter((brand) =>
      [brand.name, brand.id, brand.category ?? ''].some((text) =>
        text.toLowerCase().includes(needle)
      )
    )
  })

  function fail(failure: unknown) {
    error.value =
      failure instanceof DesignSystemError
        ? failure
        : new DesignSystemError('invalid-tokens', String(failure))
  }

  async function loadBrands() {
    if (brandsLoading.value || brandsLoaded.value) return
    brandsLoading.value = true
    try {
      brands.value = await host.listBrands()
      error.value = null
    } catch (failure) {
      fail(failure)
    } finally {
      brandsLoading.value = false
      brandsLoaded.value = true
    }
  }

  async function run(next: DesignSystemBusy, action: () => Promise<DesignSystemResult>) {
    if (busy.value) return
    busy.value = next
    error.value = null
    try {
      result.value = await action()
      selection.value = result.value.selection
    } catch (failure) {
      // Closing the folder picker is not a failure.
      if (!(failure instanceof DesignSystemError && failure.code === 'no-folder')) fail(failure)
    } finally {
      busy.value = null
    }
  }

  const scan = () => run({ kind: 'scan' }, () => scanProjectIntoDocument(host, store))
  const chooseBrand = (id: string) =>
    run({ kind: 'brand', id }, () => loadBrandIntoDocument(host, store, id))

  return {
    brands,
    brandsLoading,
    brandsLoaded,
    filteredBrands,
    query,
    busy,
    error,
    result,
    selection,
    loadBrands,
    scan,
    chooseBrand
  }
}
