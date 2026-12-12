import { compact } from 'es-toolkit'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import * as v from 'valibot'

import { htmlTitle } from './bundle'
import { PROTOTYPE_PLATFORMS, type Prototype, type PrototypeFile } from './types'

/**
 * A saved prototype is a zip: its files at the top, as the agent wrote them, and a
 * `prototype.json` that names the title, the platform, and the first screen. Any zip of linked
 * pages opens too, with those guessed. Opening an archive reads text only and keeps nothing that
 * could write outside the prototype.
 */

const MANIFEST = 'prototype.json'
const ARCHIVE_SUFFIX = '.prototype.zip'
const TEXT_FILE = /\.(html?|css|m?js|json|svg|txt|md)$/i

export const MAX_ARCHIVE_BYTES = 20 * 1024 * 1024
export const MAX_FILE_BYTES = 5 * 1024 * 1024
export const MAX_FILES = 200
/** The most every kept file may hold together once unpacked, as the archive declares it. */
export const MAX_UNPACKED_BYTES = 50 * 1024 * 1024
/** The most entries an archive may list, the skipped ones (folders, hidden files) included. */
export const MAX_ENTRIES = 1000

export type ArchiveErrorCode = 'unreadable' | 'too-large' | 'no-page'

export class PrototypeArchiveError extends Error {
  constructor(
    readonly code: ArchiveErrorCode,
    detail?: string
  ) {
    super(`The prototype archive is not usable: ${detail ?? code}`)
    this.name = 'PrototypeArchiveError'
  }
}

const manifestSchema = v.object({
  title: v.optional(v.string()),
  platform: v.optional(v.picklist(PROTOTYPE_PLATFORMS)),
  entry: v.optional(v.string())
})

function hasControlCharacter(text: string): boolean {
  return Array.from(text).some((char) => char.charCodeAt(0) < 0x20)
}

/**
 * A file's name inside a prototype: `/` separators, no empty or `.` parts, nothing hidden, and
 * no `..` or leading `/`, which would leave the folder it is written to. Null for any other.
 */
export function safeFileName(name: string): string | null {
  const parts = name.replaceAll('\\', '/').split('/')
  if (parts[0] === '' && parts.length > 1) return null
  const kept = parts.filter((part) => part !== '' && part !== '.')
  const unsafe = kept.some(
    (part) => part === '..' || part.startsWith('.') || hasControlCharacter(part)
  )
  return unsafe || kept.length === 0 ? null : kept.join('/')
}

/** Whether `name` is a kind of file a prototype keeps: the pages and what they load. */
export function isPrototypeTextFile(name: string): boolean {
  return TEXT_FILE.test(name)
}

/** The name an archive of a prototype is saved under. */
export function archiveFileName(title: string): string {
  const stem = compact(title.split(/[^\p{L}\p{N}]+/u)).join('-')
  return `${stem || 'prototype'}${ARCHIVE_SUFFIX}`
}

export function packPrototype(prototype: Prototype): Uint8Array {
  const manifest = {
    format: 1,
    title: prototype.title,
    platform: prototype.platform,
    entry: prototype.entry
  }
  const entries: Record<string, Uint8Array> = {
    [MANIFEST]: strToU8(JSON.stringify(manifest, null, 2))
  }
  for (const file of prototype.files) entries[file.name] = strToU8(file.content)
  return zipSync(entries)
}

function decodeText(bytes: Uint8Array): string | null {
  try {
    const text = strFromU8(bytes)
    return text.includes('\u0000') || text.includes('�') ? null : text
  } catch {
    return null
  }
}

/** The folder every file shares, as an archive made by zipping a folder has, or ''. */
function sharedFolder(names: readonly string[]): string {
  const first = names[0]?.split('/')[0]
  return first && names.every((name) => name.startsWith(`${first}/`)) ? `${first}/` : ''
}

export function unpackPrototype(bytes: Uint8Array): Prototype {
  if (bytes.byteLength > MAX_ARCHIVE_BYTES)
    throw new PrototypeArchiveError(
      'too-large',
      `the archive holds more than ${MAX_ARCHIVE_BYTES} bytes`
    )
  const counted = { entries: 0, files: 0, bytes: 0, refused: null as string | null }
  let entries: Record<string, Uint8Array>
  try {
    entries = unzipSync(bytes, {
      // Decided from the sizes the archive declares, before anything inflates: each file, every
      // kept file together, and how many entries there are, so a zip bomb never unpacks.
      filter: (entry) => {
        if (counted.refused) return false
        counted.entries += 1
        if (counted.entries > MAX_ENTRIES) {
          counted.refused = `it lists more than ${MAX_ENTRIES} entries`
          return false
        }
        if (entry.name.endsWith('/') || safeFileName(entry.name) === null) return false
        if (entry.originalSize > MAX_FILE_BYTES) {
          counted.refused = `a file holds more than ${MAX_FILE_BYTES} bytes`
        } else if (counted.files >= MAX_FILES) {
          counted.refused = `it holds more than ${MAX_FILES} files`
        } else if (counted.bytes + entry.originalSize > MAX_UNPACKED_BYTES) {
          counted.refused = `its files hold more than ${MAX_UNPACKED_BYTES} bytes together`
        }
        if (counted.refused) return false
        counted.files += 1
        counted.bytes += entry.originalSize
        return true
      }
    })
  } catch {
    throw new PrototypeArchiveError('unreadable')
  }
  if (counted.refused) throw new PrototypeArchiveError('too-large', counted.refused)

  const kept = Object.keys(entries).flatMap((raw) => {
    const name = safeFileName(raw)
    return name ? [{ raw, name }] : []
  })
  const folder = sharedFolder(kept.map((entry) => entry.name))
  let manifest: v.InferOutput<typeof manifestSchema> = {}
  const files: PrototypeFile[] = []
  for (const { raw, name } of kept) {
    const relative = name.slice(folder.length)
    if (relative === MANIFEST) {
      const parsed = v.safeParse(
        v.pipe(v.string(), v.parseJson(), manifestSchema),
        decodeText(entries[raw]) ?? ''
      )
      if (parsed.success) manifest = parsed.output
    } else if (isPrototypeTextFile(relative)) {
      const content = decodeText(entries[raw])
      if (content !== null) files.push({ name: relative, content })
    }
  }
  files.sort((a, b) => (a.name < b.name ? -1 : 1))

  const pages = files.filter((file) => /\.html?$/i.test(file.name))
  if (pages.length === 0) throw new PrototypeArchiveError('no-page')
  const entry =
    pages.find((file) => file.name === manifest.entry) ??
    pages.find((file) => /(^|\/)index\.html?$/i.test(file.name)) ??
    pages[0]
  return {
    title: manifest.title || htmlTitle(entry.content) || 'Prototype',
    platform: manifest.platform ?? 'web',
    entry: entry.name,
    files
  }
}
