import { describe, expect, test } from 'bun:test'

import { asDouble } from '@open-pencil/test-support/doubles'

import {
  designSystemPanelOpen,
  selectedDesignSystem,
  selectedDesignSystemId,
  selectedDesignSystemMarkdown
} from '@/app/design-system/selection'
import type { SelectedDesignSystem } from '@/app/design-system/types'
import type { EditorStore } from '@/app/editor/active-store'

function store(): EditorStore {
  return asDouble<EditorStore>({})
}

const shadcn: SelectedDesignSystem = {
  origin: 'brand',
  id: 'shadcn',
  name: 'Shadcn',
  designMd: '# Design System Inspired by Shadcn\n',
  tokenCount: 12
}

describe('the selected design system', () => {
  test('is empty until one is chosen, then answers with the brand id and the DESIGN.md text', () => {
    const one = store()
    expect(selectedDesignSystemId(one)).toBeNull()
    expect(selectedDesignSystemMarkdown(one)).toBeNull()
    selectedDesignSystem(one).value = shadcn
    expect(selectedDesignSystemId(one)).toBe('shadcn')
    expect(selectedDesignSystemMarkdown(one)).toBe(shadcn.designMd)
  })

  test('belongs to its document', () => {
    const first = store()
    const second = store()
    selectedDesignSystem(first).value = shadcn
    expect(selectedDesignSystemId(second)).toBeNull()
    expect(selectedDesignSystem(first)).toBe(selectedDesignSystem(first))
  })

  test('the panel is closed until it is opened, per document', () => {
    const first = store()
    const second = store()
    expect(designSystemPanelOpen(first).value).toBe(false)
    designSystemPanelOpen(first).value = true
    expect(designSystemPanelOpen(first).value).toBe(true)
    expect(designSystemPanelOpen(second).value).toBe(false)
  })
})
