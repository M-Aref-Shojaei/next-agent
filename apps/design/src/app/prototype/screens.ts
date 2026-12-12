import { layerCode, type CodeFile } from '@open-pencil/core/io'
import type { SceneGraph } from '@open-pencil/scene-graph'
import { imageDataURL, svgDataURL } from '@open-pencil/scene-graph/images'

import { SCREENS_HTML_CHARS } from './prompts'
import type { PrototypeFile } from './types'

/**
 * The canvas's own screens as the start of a prototype: each selected layer as the HTML page the
 * Code panel's HTML export makes of it, for the agent to link into a clickable prototype. Image
 * files the export writes stay out of the request under their paths, and go back into the
 * prototype's pages as data URLs once the agent is done.
 */

/** One screen: the HTML file the prototype keeps it in, the layer's name, and its page. */
export interface PrototypeScreen {
  file: string
  name: string
  html: string
}

/** The screens a prototype starts from, and the images their pages name, by path. */
export interface ScreenSeed {
  screens: PrototypeScreen[]
  /** Each image path the pages use, mapped to its data URL. */
  images: Record<string, string>
}

/** The most screens one request carries; more would not fit the agent's message. */
export const MAX_SCREENS = 8

export type ScreensErrorCode = 'none' | 'too-many' | 'empty' | 'too-large'

export class ScreensError extends Error {
  constructor(readonly code: ScreensErrorCode) {
    super(`Screens: ${code}`)
    this.name = 'ScreensError'
  }
}

/** The first screen is the one the player opens, so it takes the entry file's name. */
const ENTRY_FILE = 'index.html'

/** A file name from a layer's name: lowercase words joined by `-`, unique among the others. */
function screenFile(name: string, taken: Set<string>): string {
  const base =
    name
      .normalize('NFKD')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'screen'
  let file = `${base}.html`
  for (let n = 2; taken.has(file) || file === ENTRY_FILE; n++) file = `${base}-${n}.html`
  taken.add(file)
  return file
}

/** Each layer of `ids`, in order, as a screen; the first is the prototype's first screen. */
export async function exportScreens(
  graph: SceneGraph,
  ids: readonly string[]
): Promise<ScreenSeed> {
  if (ids.length === 0) throw new ScreensError('none')
  if (ids.length > MAX_SCREENS) throw new ScreensError('too-many')
  const taken = new Set<string>()
  const screens: PrototypeScreen[] = []
  const images: Record<string, string> = {}
  for (const id of ids) {
    const layer = graph.getNode(id)
    if (!layer) continue
    const code = await layerCode(graph, [id], {
      framework: 'html',
      styling: 'css'
    })
    const page = code.at(0)
    if (!page || typeof page.content !== 'string' || !page.content.trim()) continue
    const file = screens.length === 0 ? ENTRY_FILE : screenFile(layer.name, taken)
    // Each export numbers its images from 1, so each screen's images take its file's name.
    const stem = file.slice(0, -'.html'.length)
    let html = page.content
    const assets = code
      .slice(1)
      .filter(
        (asset): asset is CodeFile & { content: Uint8Array } => typeof asset.content !== 'string'
      )
      .sort((a, b) => b.path.length - a.path.length)
    for (const asset of assets) {
      const slash = asset.path.lastIndexOf('/')
      const path = `${asset.path.slice(0, slash + 1)}${stem}-${asset.path.slice(slash + 1)}`
      html = html.replaceAll(asset.path, path)
      images[path] = asset.path.toLowerCase().endsWith('.svg')
        ? svgDataURL(new TextDecoder().decode(asset.content))
        : imageDataURL(asset.content)
    }
    screens.push({ file, name: layer.name, html })
  }
  if (screens.length === 0) throw new ScreensError('empty')
  // A screen cut short could not be kept as it is, so a selection too large is refused whole.
  const size = screens.reduce((sum, screen) => sum + screen.html.length, 0)
  if (size > SCREENS_HTML_CHARS) throw new ScreensError('too-large')
  return { screens, images }
}

/** The prototype's text files with each image path the screens used put back as its data URL. */
export function restoreImages(
  files: readonly PrototypeFile[],
  images: Readonly<Record<string, string>>
): PrototypeFile[] {
  const paths = Object.keys(images).sort((a, b) => b.length - a.length)
  if (paths.length === 0) return [...files]
  return files.map((file) => ({
    name: file.name,
    // An agent may write a path as `./assets/…`; the data URL takes the `./` too.
    content: paths.reduce(
      (text, path) => text.replaceAll(`./${path}`, images[path]).replaceAll(path, images[path]),
      file.content
    )
  }))
}
