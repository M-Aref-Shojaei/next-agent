import { dirname, join } from 'pathe'

import { saveExportedFile } from '@/app/document/export/files'
import { downloadBlob } from '@/app/document/io/browser'
import type { EditorStore } from '@/app/editor/active-store'
import { isTauri } from '@/app/tauri/env'

import { archiveFileName, packPrototype, unpackPrototype } from './archive'
import type { Prototype } from './types'

const ARCHIVE_MIME = 'application/zip'

/**
 * Saves a prototype as a zip of its files. The desktop app asks where, starting in the folder of
 * the open document, so the prototype lands next to it; a browser saves through its file picker or
 * downloads the zip. Resolves false when the person cancelled.
 */
export async function savePrototype(store: EditorStore, prototype: Prototype): Promise<boolean> {
  const fileName = archiveFileName(prototype.title)
  const documentPath = store.getDocumentFilePath()
  const target = isTauri() && documentPath ? join(dirname(documentPath), fileName) : fileName
  return saveExportedFile(
    packPrototype(prototype),
    target,
    'Prototype',
    '.zip',
    ARCHIVE_MIME,
    downloadBlob
  )
}

/** Reads a prototype from a zip the person picked. Throws `PrototypeArchiveError` when unusable. */
export async function openPrototypeFile(file: File): Promise<Prototype> {
  return unpackPrototype(new Uint8Array(await file.arrayBuffer()))
}
