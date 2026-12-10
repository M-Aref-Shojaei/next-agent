/** The colour scheme a custom property is declared for. */
export type CSSScheme = 'light' | 'dark'

/** One `--name: value` declaration from a style sheet, with the scheme its rule applies in. */
export interface CSSProperty {
  name: string
  value: string
  scheme: CSSScheme
}

/** Selectors that style the whole document: where a design system's tokens are declared. */
const ROOT_SELECTOR = /^(?::root|html|body|\*)$/i
const DARK_SELECTOR =
  /(?:\.dark\b|\[data-theme=["']?dark["']?\]|\[data-mode=["']?dark["']?\]|\.theme-dark\b)/i
const DARK_MEDIA = /prefers-color-scheme\s*:\s*dark/i
const SKIPPED_AT_RULES =
  /^@(?:font-face|keyframes|property|page|counter-style|font-feature-values)\b/i
const GROUPING_AT_RULES = /^@(?:media|supports|layer|container|scope)\b/i

function stripComments(css: string): string {
  return css.replaceAll(/\/\*[\s\S]*?(?:\*\/|$)/g, '')
}

/** The index of the character closing the bracket at `open`, or the end when it never closes. */
function matching(text: string, open: number, up: string, down: string): number {
  let depth = 0
  let quote = ''
  for (let i = open; i < text.length; i++) {
    const char = text[i]
    if (quote) {
      if (char === '\\') i++
      else if (char === quote) quote = ''
    } else if (char === '"' || char === "'") quote = char
    else if (char === up) depth++
    else if (char === down && --depth === 0) return i
  }
  return text.length
}

/** Splits at `separator` outside strings and parentheses. */
function splitTopLevel(text: string, separator: string): string[] {
  const parts: string[] = []
  let depth = 0
  let quote = ''
  let start = 0
  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    if (quote) {
      if (char === '\\') i++
      else if (char === quote) quote = ''
    } else if (char === '"' || char === "'") quote = char
    else if (char === '(' || char === '[') depth++
    else if (char === ')' || char === ']') depth = Math.max(0, depth - 1)
    else if (char === separator && depth === 0) {
      parts.push(text.slice(start, i))
      start = i + 1
    }
  }
  parts.push(text.slice(start))
  return parts
}

/** The scheme a selector list declares for, or undefined when it styles nothing global. */
function schemeOfSelectors(prelude: string): CSSScheme | undefined {
  const selectors = splitTopLevel(prelude, ',').map((selector) => selector.trim())
  const dark = selectors.some((selector) => DARK_SELECTOR.test(selector))
  if (dark) return 'dark'
  const global = selectors.some((selector) => {
    // `html`, `:root`, and the like, possibly with attribute selectors such as `:root[lang]`.
    const head = selector
      .replace(/\[[^\]]*\]/g, '')
      .replace(/:(?!root\b)[\w-]+(?:\([^)]*\))?/gi, '')
    return ROOT_SELECTOR.test(head.trim())
  })
  return global ? 'light' : undefined
}

function declarations(body: string, scheme: CSSScheme, into: CSSProperty[]): void {
  for (const declaration of splitTopLevel(body, ';')) {
    const colon = declaration.indexOf(':')
    if (colon === -1) continue
    const name = declaration.slice(0, colon).trim()
    if (!/^--[^\s:;{}]+$/.test(name)) continue
    const value = declaration
      .slice(colon + 1)
      .replace(/\s*!important\s*$/i, '')
      .trim()
    if (value) into.push({ name, value, scheme })
  }
}

function walk(css: string, scheme: CSSScheme, into: CSSProperty[]): void {
  let at = 0
  while (at < css.length) {
    const open = css.indexOf('{', at)
    if (open === -1) return
    const prelude = css.slice(at, open).trim()
    const close = matching(css, open, '{', '}')
    const body = css.slice(open + 1, close)
    at = close + 1
    if (prelude.startsWith('@')) {
      if (SKIPPED_AT_RULES.test(prelude) || !GROUPING_AT_RULES.test(prelude)) continue
      walk(body, DARK_MEDIA.test(prelude) ? 'dark' : scheme, into)
      continue
    }
    const own = schemeOfSelectors(prelude)
    if (own) declarations(body, own === 'dark' ? 'dark' : scheme, into)
  }
}

/**
 * The custom properties a style sheet declares on the document (`:root`, `html`, `body`), with the
 * dark scheme taken from `prefers-color-scheme: dark` and from `.dark` / `[data-theme=dark]`
 * selectors. Rules for other selectors are component styles, not tokens, and are left out.
 */
export function parseCustomProperties(css: string): CSSProperty[] {
  const found: CSSProperty[] = []
  walk(stripComments(css), 'light', found)
  return found
}
