import { describe, expect, test } from 'bun:test'

import { strToU8, unzipSync, zipSync } from 'fflate'

import {
  MAX_ENTRIES,
  MAX_FILES,
  MAX_FILE_BYTES,
  MAX_UNPACKED_BYTES,
  PrototypeArchiveError,
  archiveFileName,
  packPrototype,
  safeFileName,
  unpackPrototype
} from '@/app/prototype/archive'
import type { Prototype } from '@/app/prototype/types'

const PROTOTYPE: Prototype = {
  title: 'Café ☕ app',
  platform: 'mobile',
  entry: 'home.html',
  files: [
    { name: 'home.html', content: '<html><body><a href="list.html">List</a></body></html>' },
    { name: 'list.html', content: '<html><body>List ✓</body></html>' },
    { name: 'assets/style.css', content: 'body{margin:0}' }
  ]
}

function zipOf(entries: Record<string, string>): Uint8Array {
  return zipSync(Object.fromEntries(Object.entries(entries).map(([k, v]) => [k, strToU8(v)])))
}

describe('saving a prototype', () => {
  test('reopens exactly as it was saved', () => {
    const reopened = unpackPrototype(packPrototype(PROTOTYPE))
    expect(reopened).toEqual({
      ...PROTOTYPE,
      files: PROTOTYPE.files.toSorted((a, b) => (a.name < b.name ? -1 : 1))
    })
  })

  test('holds the files at the top of the archive beside a manifest', () => {
    const names = Object.keys(unzipSync(packPrototype(PROTOTYPE))).toSorted()
    expect(names).toEqual(['assets/style.css', 'home.html', 'list.html', 'prototype.json'])
  })

  test('names the file after the title, safe on any disk', () => {
    expect(archiveFileName('Café ☕ app')).toBe('Café-app.prototype.zip')
    expect(archiveFileName('../../etc/x: y*')).toBe('etc-x-y.prototype.zip')
    expect(archiveFileName('   ')).toBe('prototype.prototype.zip')
  })
})

describe('opening a prototype archive', () => {
  test('takes an archive without a manifest, with its pages and the first title', () => {
    const opened = unpackPrototype(
      zipOf({
        'site/index.html': '<title>Shop</title><a href="b.html">b</a>',
        'site/b.html': '<p>b</p>',
        'site/style.css': 'p{}'
      })
    )
    expect(opened.entry).toBe('index.html')
    expect(opened.title).toBe('Shop')
    expect(opened.platform).toBe('web')
    expect(opened.files.map((file) => file.name).toSorted()).toEqual([
      'b.html',
      'index.html',
      'style.css'
    ])
  })

  test('drops paths that climb out, hidden files, and files that are not text', () => {
    const zip = zipSync({
      'index.html': strToU8('<p>ok</p>'),
      '../evil.html': strToU8('<p>evil</p>'),
      '/abs.html': strToU8('<p>abs</p>'),
      '.hidden/secret.html': strToU8('<p>s</p>'),
      '__MACOSX/._index.html': strToU8('x'),
      'photo.png': new Uint8Array([137, 80, 78, 71, 0, 255, 254])
    })
    expect(unpackPrototype(zip).files.map((file) => file.name)).toEqual(['index.html'])
  })

  test('refuses an archive with no page, and bytes that are not an archive', () => {
    expect(() => unpackPrototype(zipOf({ 'style.css': 'p{}' }))).toThrow(PrototypeArchiveError)
    expect(() => unpackPrototype(new Uint8Array([1, 2, 3]))).toThrow(PrototypeArchiveError)
  })

  function tooLarge(zip: Uint8Array): unknown {
    try {
      unpackPrototype(zip)
    } catch (failure) {
      return failure instanceof PrototypeArchiveError ? failure.code : failure
    }
    return null
  }

  test('refuses an archive whose files together declare more than the unpacked cap', () => {
    // Each file is under the per-file cap; together they pass the total. Zeros pack to almost nothing.
    const size = MAX_FILE_BYTES - 1
    const count = Math.ceil(MAX_UNPACKED_BYTES / size) + 1
    const entries: Record<string, Uint8Array> = { 'index.html': strToU8('<p>i</p>') }
    for (let i = 0; i < count; i++) entries[`page-${i}.html`] = new Uint8Array(size)
    const zip = zipSync(entries, { level: 1 })
    expect(zip.byteLength).toBeLessThan(MAX_FILE_BYTES)
    expect(tooLarge(zip)).toBe('too-large')
  })

  test('refuses an archive with more kept files, or more entries, than the caps', () => {
    const pages: Record<string, string> = {}
    for (let i = 0; i <= MAX_FILES; i++) pages[`p${i}.html`] = '<p>x</p>'
    expect(tooLarge(zipOf(pages))).toBe('too-large')

    // Entries that are skipped (here: hidden files) still count against the entry cap.
    const skipped: Record<string, string> = { 'index.html': '<p>i</p>' }
    for (let i = 0; i <= MAX_ENTRIES; i++) skipped[`.hidden/${i}`] = ''
    expect(tooLarge(zipOf(skipped))).toBe('too-large')
  })

  test('the error names which cap the archive passed', () => {
    const pages: Record<string, string> = {}
    for (let i = 0; i <= MAX_FILES; i++) pages[`p${i}.html`] = '<p>x</p>'
    expect(() => unpackPrototype(zipOf(pages))).toThrow(/more than 200 files/)
  })

  test('ignores a manifest that names an entry the archive lacks', () => {
    const zip = zipOf({
      'prototype.json': JSON.stringify({
        format: 1,
        title: 'T',
        platform: 'mobile',
        entry: 'x.html'
      }),
      'index.html': '<p>i</p>'
    })
    expect(unpackPrototype(zip)).toMatchObject({
      title: 'T',
      platform: 'mobile',
      entry: 'index.html'
    })
  })
})

describe('safe file names', () => {
  test.each([
    ['a/b.html', 'a/b.html'],
    ['./a.html', 'a.html'],
    ['a\\b.html', 'a/b.html'],
    ['a//b.html', 'a/b.html'],
    ['../a.html', null],
    ['a/../../b.html', null],
    ['/a.html', null],
    ['.git/config', null],
    ['a/.env', null],
    ['a/\u0000b.html', null],
    ['', null]
  ])('%s -> %s', (name, expected) => {
    expect(safeFileName(name)).toBe(expected)
  })
})
