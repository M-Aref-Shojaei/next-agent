import {
  OPENPENCIL_EXTENSION,
  colorValue,
  groupTokens,
  type DtcgToken,
  type PlacedToken
} from './dtcg'
import { DesignSystemError } from './errors'
import type { DesignSystemTokens } from './types'

const COLOR_LITERAL = /`(#[0-9a-f]{3,8}|(?:rgb|hsl|oklch|hwb|lab|lch)a?\([^`)]*\))`/i
const NUMBER_TOKEN = /\d+(?:\.\d+)?/g

function slug(text: string): string {
  return text
    .toLowerCase()
    .replaceAll(/\([^)]*\)/g, ' ')
    .replaceAll(/[^a-z0-9.]+/g, '-')
    .replaceAll('.', '-')
    .replaceAll(/^-+|-+$/g, '')
}

/** The numbers a scale line lists (`12/14/16`, `2, 3, 4px`), up to where its explanation starts. */
function scaleNumbers(list: string): number[] {
  const own = list.split(/\s[—–-]\s|\.\s/)[0] ?? ''
  return [...own.matchAll(NUMBER_TOKEN)].map((match) => Number(match[0]))
}

function dimension(value: number): DtcgToken {
  return { $type: 'dimension', $value: { value, unit: 'px' } }
}

interface Reader {
  tokens: PlacedToken[]
  seen: Set<string>
}

function add(reader: Reader, path: string[], token: DtcgToken): void {
  const key = path.join('.')
  if (reader.seen.has(key) || path.some((part) => !part)) return
  reader.seen.add(key)
  reader.tokens.push({ path, token })
}

/** `- **Name:** `#hex`` and `- **Name** (`#hex`): ...`, the two ways a colour is listed. */
function readColor(reader: Reader, line: string): void {
  const literal = COLOR_LITERAL.exec(line)
  const name = /\*\*([^*]+)\*\*/.exec(line)?.[1]
  if (!literal?.[1] || !name) return
  const value = colorValue(literal[1])
  if (value)
    add(reader, ['color', slug(name.replace(/:\s*$/, ''))], { $type: 'color', $value: value })
}

function readTypography(reader: Reader, line: string, heading: string): void {
  const families = /\*\*Families?:?\*\*:?\s*(.+)/i.exec(line)?.[1]
  if (families) {
    for (const entry of families.split(',')) {
      const [role, name] = entry.includes('=') ? entry.split('=') : ['primary', entry]
      if (role && name.trim())
        add(reader, ['font', slug(role)], { $type: 'fontFamily', $value: [name.trim()] })
    }
    return
  }
  if (/font famil/i.test(heading)) {
    const name = /^\s*[-*]\s+\*\*([^*]+)\*\*/.exec(line)?.[1]
    if (name) {
      const role = reader.tokens.some((entry) => entry.path[0] === 'font') ? slug(name) : 'primary'
      add(reader, ['font', role], { $type: 'fontFamily', $value: [name.trim()] })
    }
  }
  const weights = /\bweights?\b[^:]*:\s*(.+)/i.exec(line)?.[1]
  if (weights) {
    for (const weight of scaleNumbers(weights).filter((n) => n >= 100 && n <= 1000))
      add(reader, ['weight', String(weight)], { $type: 'fontWeight', $value: weight })
  }
  const sizes = /\bscale\b[^:]*:\*{0,2}\s*(.+)/i.exec(line)?.[1]
  if (sizes)
    for (const size of scaleNumbers(sizes))
      add(reader, ['size', slug(String(size))], dimension(size))
}

function readSpacing(reader: Reader, line: string): void {
  const scale = /\bscale\b[^:]*:\*{0,2}\s*(.+)/i.exec(line)?.[1]
  if (scale)
    for (const step of scaleNumbers(scale))
      add(reader, ['spacing', slug(String(step))], dimension(step))
  const base = /\bbase unit\b[^:]*:\*{0,2}\s*(\d+(?:\.\d+)?)px/i.exec(line)?.[1]
  if (base) add(reader, ['spacing', 'base'], dimension(Number(base)))
}

function readRadius(reader: Reader, line: string): void {
  const row = /^\|\s*(\d+(?:\.\d+)?)px\s*\|/.exec(line.trim())?.[1]
  if (row) add(reader, ['radius', slug(row)], dimension(Number(row)))
  const scale = /\bradius\b[^:]*\bscale\b[^:]*:\*{0,2}\s*(.+)/i.exec(line)?.[1]
  if (scale)
    for (const step of scaleNumbers(scale))
      add(reader, ['radius', slug(String(step))], dimension(step))
}

/** The system's name from `# Design System Inspired by X`, or the title as it is. */
function systemName(markdown: string, fallback: string): string {
  const title = /^#\s+(.+)$/m.exec(markdown)?.[1]?.trim()
  if (!title) return fallback
  return title.replace(/^design system(?: inspired by)?\s*/i, '').trim() || fallback
}

/**
 * Design tokens from the nine-section `DESIGN.md` Open Design's brand systems and our builder
 * write: colours listed in bold with a hex in backticks, font families, weights, type and
 * spacing scales, and a radius table. What a document lists in other shapes is left out, which is
 * why a brand's `tokens.css` is read instead whenever it ships one.
 *
 * @throws DesignSystemError `no-tokens` when no section lists anything this reads.
 */
export function designMdToDesignTokens(markdown: string, fallbackName: string): DesignSystemTokens {
  const reader: Reader = { tokens: [], seen: new Set() }
  let section = ''
  let sub = ''
  for (const line of markdown.split(/\r?\n/)) {
    const h2 = /^##\s+(.*)$/.exec(line)
    const h3 = /^###\s+(.*)$/.exec(line)
    if (h2) {
      section = h2[1]
      sub = ''
      continue
    }
    if (h3) {
      sub = h3[1]
      continue
    }
    const heading = `${section} ${sub}`
    if (/colou?r/i.test(section) || /^colou?r/i.test(sub)) readColor(reader, line)
    if (/typograph/i.test(section)) readTypography(reader, line, sub)
    if (/spacing/i.test(heading)) readSpacing(reader, line)
    if (/radius/i.test(heading)) readRadius(reader, line)
  }
  if (reader.tokens.length === 0) throw new DesignSystemError('no-tokens')
  const name = systemName(markdown, fallbackName).replaceAll(/[\\/]+/g, '-')
  const document = {
    $extensions: { [OPENPENCIL_EXTENSION]: { collection: name, mode: 'Light', default: true } },
    ...groupTokens(reader.tokens)
  }
  return {
    name,
    files: [{ path: `${name}/Light.tokens.json`, text: JSON.stringify(document, null, 2) }],
    tokenCount: reader.tokens.length,
    skipped: []
  }
}
