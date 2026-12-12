import { describe, expect, test } from 'bun:test'

import { designMdToDesignTokens } from '@/app/design-system/design-md'
import { DesignSystemError } from '@/app/design-system/errors'

import { fixture, modeDocument, tokenAt } from '#tests/helpers/design-system/tokens'

function group(document: Record<string, unknown>, path: string): string[] {
  const found = tokenAt(document, path)
  return typeof found === 'object' && found !== null ? Object.keys(found) : []
}

function hex(document: Record<string, unknown>, path: string): unknown {
  return tokenAt(document, `${path}/$value/hex`)
}

describe('DESIGN.md to design tokens', () => {
  test('reads the colours, families, weights, scales, and spacing of a bullet-style system', () => {
    const result = designMdToDesignTokens(fixture('shadcn.DESIGN.md'), 'fallback')
    const tokens = modeDocument(result, 'Light')
    expect(result.name).toBe('Shadcn')
    expect(result.files.map((file) => file.path)).toEqual(['Shadcn/Light.tokens.json'])
    expect(tokenAt(tokens, 'color/primary')).toMatchObject({
      $type: 'color',
      $value: { hex: '#000000' }
    })
    expect(hex(tokens, 'color/danger')).toBe('#dc2626')
    expect(hex(tokens, 'color/surface')).toBe('#ffffff')
    expect(hex(tokens, 'color/text')).toBe('#111827')
    expect(tokenAt(tokens, 'font/primary')).toEqual({ $type: 'fontFamily', $value: ['Geist'] })
    expect(tokenAt(tokens, 'font/mono/$value')).toEqual(['Fira Code'])
    expect(group(tokens, 'weight')).toEqual([
      '100',
      '200',
      '300',
      '400',
      '500',
      '600',
      '700',
      '800',
      '900'
    ])
    expect(tokenAt(tokens, 'weight/600')).toEqual({ $type: 'fontWeight', $value: 600 })
    expect(group(tokens, 'size')).toEqual(['12', '14', '16', '20', '24', '32'])
    expect(tokenAt(tokens, 'size/20')).toEqual({
      $type: 'dimension',
      $value: { value: 20, unit: 'px' }
    })
    expect(group(tokens, 'spacing')).toEqual(['4', '8', '12', '16', '24', '32'])
  })

  test('reads a prose-style system: bold names with colours in brackets, a radius table', () => {
    const result = designMdToDesignTokens(fixture('airbnb.DESIGN.md'), 'fallback')
    const tokens = modeDocument(result, 'Light')
    expect(result.name).toBe('Airbnb')
    expect(hex(tokens, 'color/rausch')).toBe('#ff385c')
    expect(hex(tokens, 'color/deep-rausch')).toBe('#e00b41')
    expect(hex(tokens, 'color/ink-black')).toBe('#222222')
    expect(hex(tokens, 'color/canvas-white')).toBe('#ffffff')
    expect(tokenAt(tokens, 'font/primary/$value')).toEqual(['Airbnb Cereal VF'])
    // Only the weights the sentence lists, not the 400 it mentions afterwards.
    expect(group(tokens, 'weight')).toEqual(['500', '600', '700'])
    expect(group(tokens, 'spacing')).toContain('5-5')
    expect(tokenAt(tokens, 'spacing/base')).toEqual({
      $type: 'dimension',
      $value: { value: 8, unit: 'px' }
    })
    // Radii in px; the 50% circle has no length.
    expect(group(tokens, 'radius')).toEqual(['4', '8', '14', '20', '32'])
  })

  test('falls back to the given name without a title', () => {
    const result = designMdToDesignTokens('## 2. Color\n\n- **Brand:** `#112233`\n', 'Folder name')
    expect(result.name).toBe('Folder name')
    expect(result.tokenCount).toBe(1)
  })

  test('refuses a document that holds no tokens', () => {
    expect(() =>
      designMdToDesignTokens('# Design System Inspired by X\n\nProse only.\n', 'X')
    ).toThrow(DesignSystemError)
    expect(() => designMdToDesignTokens('', 'X')).toThrow(DesignSystemError)
  })
})
