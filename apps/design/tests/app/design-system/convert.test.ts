import { describe, expect, test } from 'bun:test'

import { cssToDesignTokens } from '@/app/design-system/convert'
import { DesignSystemError } from '@/app/design-system/errors'
import type { DesignSystemTokens } from '@/app/design-system/types'

import { fixture, modeDocument, tokenAt } from '#tests/helpers/design-system/tokens'

function token(result: DesignSystemTokens, path: string, modeName = 'Light') {
  return tokenAt(modeDocument(result, modeName), path) as
    | { $type: string; $value: unknown }
    | undefined
}

describe('CSS custom properties to design tokens', () => {
  test('writes colours in every CSS notation as sRGB tokens with a hex code', () => {
    const result = cssToDesignTokens(fixture('colors.css'), 'Acme')
    expect(token(result, 'color/hex')).toMatchObject({
      $type: 'color',
      $value: { colorSpace: 'srgb', hex: '#3b5bdb', alpha: 1 }
    })
    expect(token(result, 'color/short')?.$value).toMatchObject({ hex: '#ffffff' })
    expect(token(result, 'color/rgb')?.$value).toMatchObject({
      components: [1, 0, 0],
      hex: '#ff0000'
    })
    expect(token(result, 'color/rgb-space')?.$value).toMatchObject({ alpha: 0.5 })
    expect(token(result, 'color/hsl')?.$value).toMatchObject({ hex: '#008000' })
    const oklch = token(result, 'color/oklch')?.$value as { hex: string; components: number[] }
    expect(oklch.hex).toMatch(/^#[0-9a-f]{6}$/)
    expect(oklch.components.every((c) => c >= 0 && c <= 1)).toBe(true)
    expect(token(result, 'color/name')?.$value).toMatchObject({ hex: '#663399' })
    expect(result.tokenCount).toBe(7)
    expect(result.skipped).toEqual([])
  })

  test('writes lengths in px and rem, grouped by what they size', () => {
    const result = cssToDesignTokens(
      `:root { --space-4: 16px; --radius-md: 0.5rem; --text-lg: 1.125rem; --container: 1280px; --gap-half: .5rem }`,
      'Acme'
    )
    expect(token(result, 'spacing/4')).toEqual({
      $type: 'dimension',
      $value: { value: 16, unit: 'px' }
    })
    expect(token(result, 'radius/md')?.$value).toEqual({ value: 0.5, unit: 'rem' })
    expect(token(result, 'size/lg')?.$value).toEqual({ value: 1.125, unit: 'rem' })
    expect(token(result, 'size/container')?.$value).toEqual({ value: 1280, unit: 'px' })
    expect(token(result, 'spacing/gap-half')?.$value).toEqual({ value: 0.5, unit: 'rem' })
  })

  test('writes font families as lists and weights as numbers', () => {
    const result = cssToDesignTokens(
      `:root {
        --font-sans: "Inter Var", Inter, system-ui, sans-serif;
        --font-mono: 'Fira Code', monospace;
        --font-weight-bold: 700;
        --weight-light: light;
        --lh-body: 1.5;
      }`,
      'Acme'
    )
    expect(token(result, 'font/sans')).toEqual({
      $type: 'fontFamily',
      $value: ['Inter Var', 'Inter', 'system-ui', 'sans-serif']
    })
    expect(token(result, 'font/mono')?.$value).toEqual(['Fira Code', 'monospace'])
    expect(token(result, 'weight/bold')).toEqual({ $type: 'fontWeight', $value: 700 })
    expect(token(result, 'weight/light')?.$value).toBe(300)
    expect(token(result, 'number/lh-body')).toEqual({ $type: 'number', $value: 1.5 })
  })

  test('turns var() references into aliases and follows fallbacks', () => {
    const result = cssToDesignTokens(
      `:root {
        --color-brand: #112233;
        --color-link: var(--color-brand);
        --color-alias2: var(--color-link);
        --color-fb: var(--missing, #abcdef);
        --space-1: 4px;
        --space-2: var(--space-1);
      }`,
      'Acme'
    )
    expect(token(result, 'color/link')).toEqual({ $type: 'color', $value: '{color.brand}' })
    expect(token(result, 'color/alias2')?.$value).toBe('{color.link}')
    expect(token(result, 'color/fb')?.$value).toMatchObject({ hex: '#abcdef' })
    expect(token(result, 'spacing/2')).toEqual({ $type: 'dimension', $value: '{spacing.1}' })
  })

  test('skips what design tokens cannot hold and says why', () => {
    const result = cssToDesignTokens(
      `:root {
        --ok: #fff;
        --mix: color-mix(in oklab, #000, white 10%);
        --calc: calc(1rem + 2px);
        --loop-a: var(--loop-b);
        --loop-b: var(--loop-a);
        --dangling: var(--nowhere);
        --keyword: inherit;
      }`,
      'Acme'
    )
    expect(result.tokenCount).toBe(1)
    const reasons = Object.fromEntries(result.skipped.map((entry) => [entry.name, entry.reason]))
    expect(reasons).toEqual({
      '--mix': 'unsupported-value',
      '--calc': 'unsupported-value',
      '--loop-a': 'unresolved-reference',
      '--loop-b': 'unresolved-reference',
      '--dangling': 'unresolved-reference',
      '--keyword': 'unsupported-value'
    })
  })

  test('writes a dark mode file when the CSS has dark values, falling back to the light value', () => {
    const result = cssToDesignTokens(
      `:root { --accent: #3b5bdb; --radius-md: 8px; }
       @media (prefers-color-scheme: dark) { :root { --accent: #7c93f5; } }`,
      'Acme'
    )
    expect(result.files.map((file) => file.path)).toEqual([
      'Acme/Light.tokens.json',
      'Acme/Dark.tokens.json'
    ])
    expect(token(result, 'color/accent', 'Light')?.$value).toMatchObject({ hex: '#3b5bdb' })
    expect(token(result, 'color/accent', 'Dark')?.$value).toMatchObject({ hex: '#7c93f5' })
    expect(token(result, 'radius/md', 'Dark')?.$value).toEqual({ value: 8, unit: 'px' })
    expect(modeDocument(result, 'Dark').$extensions).toMatchObject({
      'dev.openpencil': {
        collection: 'Acme',
        mode: 'Dark',
        condition: '@media (prefers-color-scheme: dark)'
      }
    })
  })

  test('writes durations, easings, and shadows', () => {
    const result = cssToDesignTokens(fixture('motion.css'), 'Acme')
    expect(token(result, 'motion/duration-fast')).toEqual({
      $type: 'duration',
      $value: { value: 150, unit: 'ms' }
    })
    expect(token(result, 'motion/ease-out')).toEqual({
      $type: 'cubicBezier',
      $value: [0.2, 0, 0, 1]
    })
    expect(token(result, 'shadow/sm')?.$type).toBe('string')
  })

  test('names the collection after the system and keeps names safe as paths', () => {
    const result = cssToDesignTokens(':root { --a: #fff }', ' my/system ')
    expect(result.name).toBe('my-system')
    expect(result.files[0]?.path).toBe('my-system/Light.tokens.json')
  })

  test('refuses CSS with no custom properties', () => {
    expect(() => cssToDesignTokens('a { color: red }', 'Acme')).toThrow(DesignSystemError)
    try {
      cssToDesignTokens('', 'Acme')
    } catch (error) {
      expect(error).toBeInstanceOf(DesignSystemError)
      expect((error as DesignSystemError).code).toBe('no-tokens')
    }
  })

  test('refuses CSS where nothing converts', () => {
    expect(() => cssToDesignTokens(':root { --a: calc(1px + 2px) }', 'Acme')).toThrow(
      DesignSystemError
    )
  })
})
