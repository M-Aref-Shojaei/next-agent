import { describe, expect, test } from 'bun:test'

import { parseCustomProperties } from '@/app/design-system/css'

describe('custom properties in CSS', () => {
  test('reads :root declarations and ignores comments, other rules, and ordinary properties', () => {
    const css = `
      /* header with --fake: 1; */
      :root {
        --accent: #3b5bdb; /* trailing */
        color: red;
        --gap : 8px;
      }
      .card { --scoped: 1px; }
    `
    expect(parseCustomProperties(css)).toEqual([
      { name: '--accent', value: '#3b5bdb', scheme: 'light' },
      { name: '--gap', value: '8px', scheme: 'light' }
    ])
  })

  test('keeps semicolons inside strings and url() in a value', () => {
    const css = `:root { --font: "A;B", sans-serif; --img: url(data:image/png;base64,AAA); --x: 1px }`
    expect(parseCustomProperties(css).map((p) => [p.name, p.value])).toEqual([
      ['--font', '"A;B", sans-serif'],
      ['--img', 'url(data:image/png;base64,AAA)'],
      ['--x', '1px']
    ])
  })

  test('puts dark-scheme media queries and dark selectors in the dark scheme', () => {
    const css = `
      :root { --bg: #fff; }
      @media (prefers-color-scheme: dark) { :root { --bg: #000; } }
      .dark { --fg: #eee; }
      [data-theme="dark"] { --muted: #888; }
      html[data-theme=dark], :root.dark { --line: #222; }
      @media (min-width: 40em) { :root { --wide: 1px; } }
      @font-face { font-family: X; src: url(x.woff2); }
    `
    expect(parseCustomProperties(css)).toEqual([
      { name: '--bg', value: '#fff', scheme: 'light' },
      { name: '--bg', value: '#000', scheme: 'dark' },
      { name: '--fg', value: '#eee', scheme: 'dark' },
      { name: '--muted', value: '#888', scheme: 'dark' },
      { name: '--line', value: '#222', scheme: 'dark' },
      { name: '--wide', value: '1px', scheme: 'light' }
    ])
  })

  test('drops !important and returns nothing for CSS without custom properties', () => {
    expect(parseCustomProperties(':root{--a:1px !important}')[0]?.value).toBe('1px')
    expect(parseCustomProperties('a { color: red }')).toEqual([])
    expect(parseCustomProperties('')).toEqual([])
  })

  test('survives unbalanced input', () => {
    expect(() => parseCustomProperties(':root { --a: 1px; ')).not.toThrow()
    expect(() => parseCustomProperties('}}} :root { --a: (1px')).not.toThrow()
  })
})
