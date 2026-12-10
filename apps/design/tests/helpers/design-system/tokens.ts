import { readFileSync } from 'node:fs'

import * as v from 'valibot'

import { isRecord } from '@open-pencil/std/records'

import type { DesignSystemTokens } from '@/app/design-system/types'

import { testPath } from '#tests/helpers/paths'

const documentSchema = v.pipe(v.string(), v.parseJson(), v.record(v.string(), v.unknown()))

/** A file of `tests/app/design-system/fixtures`. */
export function fixture(name: string): string {
  return readFileSync(testPath('fixtures/design-system', name), 'utf8')
}

/** The token document of a mode file. */
export function modeDocument(result: DesignSystemTokens, mode: string): Record<string, unknown> {
  const file = result.files.find((entry) => entry.path.endsWith(`/${mode}.tokens.json`))
  if (!file) throw new Error(`no ${mode} file in ${result.files.map((f) => f.path).join(', ')}`)
  return v.parse(documentSchema, file.text)
}

/** The group or token at a `/` path of a token document. */
export function tokenAt(document: Record<string, unknown>, path: string): unknown {
  let node: unknown = document
  for (const part of path.split('/')) node = isRecord(node) ? node[part] : undefined
  return node
}
