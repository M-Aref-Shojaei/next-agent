import { converter, formatHex, formatHex8, parse } from 'culori'

import { DesignSystemError } from './errors'

/** A W3C design token as the importer reads it. */
export interface DtcgToken {
  $type: string
  $value: unknown
}

/** A token document: groups by name, and `$` properties. */
export type DtcgGroup = { [name: string]: unknown }

/** A token that has not been placed in a group yet. */
export interface PlacedToken {
  /** The path the token is written at, such as `['color', 'accent']`. */
  path: string[]
  token: DtcgToken
}

/** The OpenPencil key `$extensions` carries a file's collection and mode under. */
export const OPENPENCIL_EXTENSION = 'dev.openpencil'

/** CSS media condition the importer turns into the Dark mode's automatic condition. */
export const DARK_CONDITION = '@media (prefers-color-scheme: dark)'

const toRGB = converter('rgb')

function round(value: number): number {
  return Number(Math.min(1, Math.max(0, value)).toFixed(6))
}

/** A CSS colour as a DTCG 2025.10 sRGB colour, brought into gamut; undefined when it is not one. */
export function colorValue(css: string) {
  // culori reads bare digits as hex, so `700` would be a colour; CSS needs a `#`, a function, or a name.
  if (!/^(?:#|[a-z])/i.test(css.trim()) || /var\(|color-mix\(|calc\(|currentcolor/i.test(css))
    return undefined
  const parsed = parse(css.trim())
  if (!parsed) return undefined
  const rgb = toRGB(parsed)
  const alpha = round(rgb.alpha ?? 1)
  const hex = (alpha < 1 ? formatHex8(rgb) : formatHex(rgb)).toLowerCase()
  return {
    colorSpace: 'srgb',
    components: [round(rgb.r), round(rgb.g), round(rgb.b)],
    alpha,
    hex
  }
}

/** Places tokens in nested groups by path. */
export function groupTokens(tokens: readonly PlacedToken[]): DtcgGroup {
  const root: DtcgGroup = {}
  for (const { path, token } of tokens) {
    let group = root
    for (const part of path.slice(0, -1)) {
      const next = group[part]
      if (typeof next !== 'object' || next === null) group[part] = {}
      group = group[part] as DtcgGroup
    }
    const leaf = path.at(-1)
    if (leaf === undefined) throw new DesignSystemError('invalid-tokens', 'a token has no path')
    group[leaf] = token
  }
  return root
}

/** The `{group.name}` alias for a token path. */
export function aliasTo(path: readonly string[]): string {
  return `{${path.join('.')}}`
}
