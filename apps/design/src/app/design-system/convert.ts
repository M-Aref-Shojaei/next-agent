import { compact, uniqBy } from 'es-toolkit/array'

import type { DesignTokenSourceFile } from '@open-pencil/core/io/formats/design-tokens'

import { parseCustomProperties, type CSSProperty } from './css'
import {
  DARK_CONDITION,
  OPENPENCIL_EXTENSION,
  aliasTo,
  colorValue,
  groupTokens,
  type PlacedToken
} from './dtcg'
import { DesignSystemError } from './errors'
import type { DesignSystemTokens, SkippedToken } from './types'

export { DesignSystemError } from './errors'
export type { DesignSystemTokens, SkippedToken } from './types'

/** A value read from CSS: a token of its own, or a reference to another custom property. */
type Classified =
  | { kind: 'token'; type: string; value: unknown }
  | { kind: 'reference'; target: string; fallback?: string }

const GENERIC_FAMILIES = new Set([
  'serif',
  'sans-serif',
  'monospace',
  'cursive',
  'fantasy',
  'system-ui',
  'ui-serif',
  'ui-sans-serif',
  'ui-monospace',
  'ui-rounded',
  'emoji',
  'math'
])
const WEIGHT_KEYWORDS: Record<string, number> = {
  thin: 100,
  'extra-light': 200,
  light: 300,
  normal: 400,
  regular: 400,
  medium: 500,
  'semi-bold': 600,
  bold: 700,
  'extra-bold': 800,
  black: 900
}
const NUMBER = String.raw`-?(?:\d+\.?\d*|\.\d+)`
const LENGTH = new RegExp(`^(${NUMBER})(px|rem)$`)
const DURATION = new RegExp(`^(${NUMBER})(ms|s)$`)
const PLAIN_NUMBER = new RegExp(`^${NUMBER}$`)
const CSS_KEYWORDS = /^(?:inherit|initial|unset|revert|revert-layer|none|auto|normal)$/i

/** The custom property a `var()` names, and what it falls back to. */
function parseReference(value: string): { target: string; fallback?: string } | undefined {
  const match = /^var\(\s*(--[^\s,)]+)\s*(?:,\s*([\s\S]*))?\)$/.exec(value.trim())
  if (!match?.[1]) return undefined
  const fallback = match[2]?.trim()
  return { target: match[1], fallback: fallback || undefined }
}

function splitFamilies(value: string): string[] {
  const families: string[] = []
  let current = ''
  let quote = ''
  for (const char of value) {
    if (quote) {
      if (char === quote) quote = ''
      else current += char
    } else if (char === '"' || char === "'") quote = char
    else if (char === ',') {
      families.push(current.trim())
      current = ''
    } else current += char
  }
  families.push(current.trim())
  return compact(families)
}

function isFontFamily(name: string, value: string): boolean {
  if (/size|weight|line|height|spacing|style|feature|tracking/i.test(name)) return false
  if (/var\(|\(/.test(value)) return false
  const families = splitFamilies(value)
  if (families.length === 0) return false
  const last = families.at(-1)?.toLowerCase() ?? ''
  if (GENERIC_FAMILIES.has(last)) return true
  return /font|family|typeface/i.test(name) && !PLAIN_NUMBER.test(value) && !LENGTH.test(value)
}

type Literal = Extract<Classified, { kind: 'token' }>

const literal = (type: string, value: unknown): Literal => ({ kind: 'token', type, value })

function classifyWeight(value: string): Literal | undefined {
  const weight = PLAIN_NUMBER.test(value)
    ? Number(value)
    : WEIGHT_KEYWORDS[value.toLowerCase().replaceAll(/\s+/g, '-')]
  return weight && weight >= 1 && weight <= 1000 ? literal('fontWeight', weight) : undefined
}

function classifyBezier(value: string): Literal | undefined {
  const inside = /^cubic-bezier\(\s*([^)]+)\)$/i.exec(value)?.[1]
  if (!inside) return undefined
  const points = inside.split(',').map((part) => Number(part.trim()))
  return points.length === 4 && points.every(Number.isFinite)
    ? literal('cubicBezier', points)
    : undefined
}

/** A length or duration the importer holds: a number and one of its two units. */
function classifyMeasure(value: string): Literal | undefined {
  const length = LENGTH.exec(value)
  if (length?.[1] && length[2])
    return literal('dimension', { value: Number(length[1]), unit: length[2] })
  const duration = DURATION.exec(value)
  if (duration?.[1] && duration[2])
    return literal('duration', { value: Number(duration[1]), unit: duration[2] })
  return undefined
}

function classifyColor(value: string): Literal | undefined {
  const color = colorValue(value)
  return color ? literal('color', color) : undefined
}

function classifyText(name: string, value: string): Literal | undefined {
  if (PLAIN_NUMBER.test(value)) return literal('number', Number(value))
  if (/shadow|elev/i.test(name) && /\d/.test(value) && !value.includes('var('))
    return literal('string', value)
  if (isFontFamily(name, value)) return literal('fontFamily', splitFamilies(value))
  return undefined
}

function classify(name: string, raw: string): Classified | undefined {
  const value = raw.trim()
  const reference = parseReference(value)
  if (reference) return { kind: 'reference', ...reference }
  if (!value || CSS_KEYWORDS.test(value)) return undefined
  // A name that says weight is read first: `black` is a weight there and a colour elsewhere.
  if (/weight/i.test(name)) return classifyWeight(value)
  return (
    classifyColor(value) ??
    classifyMeasure(value) ??
    classifyBezier(value) ??
    classifyText(name, value)
  )
}

/** The group and leaf a custom property is written at, by the kind of token it is. */
function placement(name: string, type: string, value: unknown): string[] {
  const bare = name.replace(/^--/, '').replaceAll('.', '-')
  const strip = (pattern: RegExp) => bare.replace(pattern, '') || bare
  switch (type) {
    case 'color':
      return ['color', strip(/^colou?r-/)]
    case 'fontFamily':
      return ['font', strip(/^font(?:-family)?-/)]
    case 'fontWeight':
      return ['weight', strip(/^(?:font-)?weight-/)]
    case 'duration':
    case 'cubicBezier':
      return ['motion', bare]
    case 'string':
      return ['shadow', strip(/^(?:shadow|elevation|elev)-/)]
    case 'number':
      return ['number', bare]
    default: {
      void value
      if (/(?:^|-)(?:space|spacing|gap|pad|padding|margin)(?:-|$)/i.test(bare))
        return ['spacing', strip(/^(?:space|spacing)-/)]
      if (/radius|rounded|corner/i.test(bare)) return ['radius', strip(/^(?:radius|rounded)-/)]
      return ['size', strip(/^(?:text|size|font-size)-/)]
    }
  }
}

interface Resolved {
  placed: PlacedToken
  type: string
}

/**
 * Places every custom property of one scheme: literals first, then references, so a reference
 * finds the path its target was written at. Loops and dangling references are reported.
 */
function resolveScheme(
  values: ReadonlyMap<string, string>,
  paths: Map<string, string[]>,
  skipped: Map<string, SkippedToken['reason']>
): Map<string, Resolved> {
  const classified = new Map<string, Classified>()
  for (const [name, raw] of values) {
    const found = classify(name, raw)
    if (found) classified.set(name, found)
    else skipped.set(name, 'unsupported-value')
  }
  const resolved = new Map<string, Resolved>()
  const used = new Set<string>()
  const claim = (name: string, preferred: string[]): string[] => {
    const known = paths.get(name)
    if (known) return known
    let path = preferred
    if (used.has(path.join('.'))) path = [preferred[0] ?? 'other', name.replace(/^--/, '')]
    used.add(path.join('.'))
    paths.set(name, path)
    return path
  }
  // Literals.
  for (const [name, found] of classified) {
    if (found.kind !== 'token') continue
    const path = claim(name, placement(name, found.type, found.value))
    resolved.set(name, {
      placed: { path, token: { $type: found.type, $value: found.value } },
      type: found.type
    })
  }
  // References, to a fixed point so chains of any length place.
  let progress = true
  while (progress) {
    progress = false
    for (const [name, found] of classified) {
      if (found.kind !== 'reference' || resolved.has(name)) continue
      const target = resolved.get(found.target)
      if (target) {
        const path = claim(name, placement(name, target.type, undefined))
        resolved.set(name, {
          placed: { path, token: { $type: target.type, $value: aliasTo(target.placed.path) } },
          type: target.type
        })
        progress = true
      } else if (found.fallback) {
        const fallback = classify(name, found.fallback)
        if (fallback?.kind === 'token') {
          const path = claim(name, placement(name, fallback.type, fallback.value))
          resolved.set(name, {
            placed: { path, token: { $type: fallback.type, $value: fallback.value } },
            type: fallback.type
          })
          progress = true
        }
      }
    }
  }
  for (const [name, found] of classified)
    if (found.kind === 'reference' && !resolved.has(name)) skipped.set(name, 'unresolved-reference')
  return resolved
}

/** Safe as a folder and collection name: no path separators, no surrounding space. */
function collectionName(name: string): string {
  return name.trim().replaceAll(/[\\/]+/g, '-') || 'Design system'
}

function modeFile(
  collection: string,
  mode: 'Light' | 'Dark',
  tokens: readonly PlacedToken[]
): DesignTokenSourceFile {
  const document = {
    $extensions: {
      [OPENPENCIL_EXTENSION]: {
        collection,
        mode,
        default: mode === 'Light',
        ...(mode === 'Dark' ? { condition: DARK_CONDITION } : {})
      }
    },
    ...groupTokens(tokens)
  }
  return { path: `${collection}/${mode}.tokens.json`, text: JSON.stringify(document, null, 2) }
}

/**
 * W3C tokens from a style sheet's custom properties: colours in any CSS notation, lengths, font
 * families and weights, durations, easings, and shadows, with `var()` references kept as aliases.
 * A dark scheme in the CSS becomes a Dark mode that falls back to the light value.
 *
 * @throws DesignSystemError `no-tokens` when the CSS declares no custom properties or none convert.
 */
export function cssToDesignTokens(css: string, name: string): DesignSystemTokens {
  return propertiesToDesignTokens(parseCustomProperties(css), name)
}

/** As `cssToDesignTokens`, from properties already read. */
export function propertiesToDesignTokens(
  properties: readonly CSSProperty[],
  name: string
): DesignSystemTokens {
  const collection = collectionName(name)
  if (properties.length === 0) throw new DesignSystemError('no-tokens')
  const light = new Map<string, string>()
  const dark = new Map<string, string>()
  // A later declaration wins, as in the cascade.
  for (const property of properties)
    (property.scheme === 'dark' ? dark : light).set(property.name, property.value)
  const skipped = new Map<string, SkippedToken['reason']>()
  const paths = new Map<string, string[]>()
  const lightValues = new Map([...dark, ...light])
  const lightTokens = resolveScheme(lightValues, paths, skipped)
  if (lightTokens.size === 0)
    throw new DesignSystemError('no-tokens', 'no value could be converted')
  const files = [
    modeFile(
      collection,
      'Light',
      [...lightTokens.values()].map((entry) => entry.placed)
    )
  ]
  if (dark.size > 0) {
    const darkValues = new Map([...lightValues, ...dark])
    const darkTokens = resolveScheme(darkValues, paths, new Map())
    files.push(
      modeFile(
        collection,
        'Dark',
        [...darkTokens.values()].map((entry) => entry.placed)
      )
    )
  }
  return {
    name: collection,
    files,
    tokenCount: lightTokens.size,
    skipped: uniqBy(
      [...skipped].map(([skippedName, reason]) => ({ name: skippedName, reason })),
      (entry) => entry.name
    )
  }
}
