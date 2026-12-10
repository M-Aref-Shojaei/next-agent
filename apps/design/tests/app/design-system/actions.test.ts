import { describe, expect, test } from 'bun:test'

import { createEditor } from '@open-pencil/core'
import { SceneGraph, type Variable } from '@open-pencil/scene-graph'

import { loadBrandIntoDocument, scanProjectIntoDocument } from '@/app/design-system/actions'
import { DesignSystemError, type DesignSystemErrorCode } from '@/app/design-system/errors'
import {
  hostError,
  type BrandSystem,
  type DesignSystemHost,
  type ScannedProject
} from '@/app/design-system/host'

import { fixture } from '#tests/helpers/design-system/tokens'

const shadcnMd = fixture('shadcn.DESIGN.md')

const shadcnTokens = `
:root {
  --bg: #ffffff;
  --accent: #000000;
  --accent-hover: color-mix(in oklab, var(--accent), white 10%);
  --link: var(--accent);
  --font-sans: "Geist", system-ui, sans-serif;
  --radius-md: 8px;
  --space-4: 16px;
}
@media (prefers-color-scheme: dark) { :root { --bg: #0a0a0a; } }
`

function editor() {
  const graph = new SceneGraph()
  return { graph, target: createEditor({ graph }) }
}

function fakeHost(overrides: Partial<DesignSystemHost> = {}): DesignSystemHost {
  const brand: BrandSystem = {
    id: 'shadcn',
    name: 'Shadcn',
    category: 'Modern & Minimal',
    designMd: shadcnMd,
    tokensCss: shadcnTokens
  }
  const project: ScannedProject = { name: 'shop', designMd: '# shop\n', tokensCss: shadcnTokens }
  return {
    scanProject: async () => project,
    listBrands: async () => [brand],
    readBrand: async () => brand,
    ...overrides
  }
}

function variables(graph: SceneGraph, collection: string): Variable[] {
  const found = graph.getLiveCollections().find((candidate) => candidate.name === collection)
  return found ? [...graph.variables.values()].filter((v) => v.collectionId === found.id) : []
}

function named(graph: SceneGraph, collection: string, name: string): Variable {
  const found = variables(graph, collection).find((variable) => variable.name === name)
  if (!found) throw new Error(`no variable ${name}`)
  return found
}

describe('choosing a brand', () => {
  test('loads its tokens as a variable collection with a dark mode and aliases', async () => {
    const { graph, target } = editor()
    const result = await loadBrandIntoDocument(fakeHost(), target, 'shadcn')

    const collection = graph.getLiveCollections().find((entry) => entry.name === 'Shadcn')
    expect(collection?.modes.map((mode) => mode.name)).toEqual(['Light', 'Dark'])
    expect(collection?.id).toBe(result.load.collectionId)
    expect(
      variables(graph, 'Shadcn')
        .map((variable) => variable.name)
        .sort()
    ).toEqual(['color/accent', 'color/bg', 'color/link', 'font/sans', 'radius/md', 'spacing/4'])
    const [light, dark] = collection?.modes.map((mode) => mode.modeId) ?? []
    const bg = named(graph, 'Shadcn', 'color/bg')
    expect(bg.type).toBe('COLOR')
    expect(bg.valuesByMode[light]).toMatchObject({ r: 1, g: 1, b: 1 })
    expect((bg.valuesByMode[dark] as { r: number }).r).toBeCloseTo(10 / 255, 5)
    expect(named(graph, 'Shadcn', 'color/link').valuesByMode[light]).toEqual({
      aliasId: named(graph, 'Shadcn', 'color/accent').id
    })
    expect(named(graph, 'Shadcn', 'font/sans')).toMatchObject({ type: 'STRING' })
    expect(named(graph, 'Shadcn', 'font/sans').valuesByMode[light]).toBe('Geist')
    expect(named(graph, 'Shadcn', 'spacing/4').valuesByMode[light]).toBe(16)
    expect(result.skipped.map((entry) => entry.name)).toEqual(['--accent-hover'])
    expect(result.selection).toEqual({
      origin: 'brand',
      id: 'shadcn',
      name: 'Shadcn',
      designMd: shadcnMd,
      tokenCount: 6
    })
  })

  test('reads DESIGN.md when the brand ships no tokens.css', async () => {
    const { graph, target } = editor()
    const host = fakeHost({
      readBrand: async () => ({
        id: 'shadcn',
        name: 'Shadcn',
        designMd: shadcnMd,
        tokensCss: null
      })
    })
    await loadBrandIntoDocument(host, target, 'shadcn')
    expect(named(graph, 'Shadcn', 'color/primary').type).toBe('COLOR')
    expect(
      named(graph, 'Shadcn', 'font/mono').valuesByMode[
        graph.getLiveCollections()[0]?.defaultModeId ?? ''
      ]
    ).toBe('Fira Code')
  })

  test('reads DESIGN.md when tokens.css declares nothing', async () => {
    const { graph, target } = editor()
    const host = fakeHost({
      readBrand: async () => ({
        id: 'shadcn',
        name: 'Shadcn',
        designMd: shadcnMd,
        tokensCss: '/* nothing */'
      })
    })
    await loadBrandIntoDocument(host, target, 'shadcn')
    expect(variables(graph, 'Shadcn').length).toBeGreaterThan(10)
  })

  test('choosing the same brand again updates the collection in place', async () => {
    const { graph, target } = editor()
    await loadBrandIntoDocument(fakeHost(), target, 'shadcn')
    const again = await loadBrandIntoDocument(fakeHost(), target, 'shadcn')
    expect(again.load.added).toBe(0)
    expect(again.load.updated).toBeGreaterThan(0)
    expect(graph.getLiveCollections().filter((entry) => entry.name === 'Shadcn')).toHaveLength(1)
  })

  test('is one undo step', async () => {
    const { graph, target } = editor()
    await loadBrandIntoDocument(fakeHost(), target, 'shadcn')
    expect(variables(graph, 'Shadcn').length).toBeGreaterThan(0)
    target.undoAction()
    expect(variables(graph, 'Shadcn')).toHaveLength(0)
  })

  test('passes on a catalog that cannot be read', async () => {
    const { target } = editor()
    const host = fakeHost({
      readBrand: async () => {
        throw new DesignSystemError('brand-not-found', 'nobody')
      }
    })
    await expect(loadBrandIntoDocument(host, target, 'nobody')).rejects.toMatchObject({
      code: 'brand-not-found'
    })
  })
})

describe('scanning a project', () => {
  test('loads the builder tokens as a collection named after the folder', async () => {
    const { graph, target } = editor()
    const result = await scanProjectIntoDocument(fakeHost(), target)
    expect(result.selection).toMatchObject({ origin: 'project', id: 'shop', name: 'shop' })
    expect(result.selection.designMd).toBe('# shop\n')
    expect(named(graph, 'shop', 'color/accent').type).toBe('COLOR')
  })

  test('reports no folder picked', async () => {
    const { graph, target } = editor()
    const host = fakeHost({
      scanProject: async () => {
        throw new DesignSystemError('no-folder')
      }
    })
    await expect(scanProjectIntoDocument(host, target)).rejects.toMatchObject({ code: 'no-folder' })
    expect(graph.getLiveCollections()).toHaveLength(0)
  })

  test('reports a project with no CSS', async () => {
    const { target } = editor()
    const empty = fakeHost({
      scanProject: async () => ({ name: 'x', designMd: '', tokensCss: '  \n' })
    })
    await expect(scanProjectIntoDocument(empty, target)).rejects.toMatchObject({ code: 'no-css' })
    const bare = fakeHost({
      scanProject: async () => ({ name: 'x', designMd: '', tokensCss: ':root {\n}\n' })
    })
    await expect(scanProjectIntoDocument(bare, target)).rejects.toMatchObject({ code: 'no-tokens' })
  })

  test('reports a builder that failed', async () => {
    const { graph, target } = editor()
    const host = fakeHost({
      scanProject: async () => {
        throw hostError('builder-failed: error: could not read the folder')
      }
    })
    const failure = await scanProjectIntoDocument(host, target).catch((error: unknown) => error)
    expect(failure).toBeInstanceOf(DesignSystemError)
    expect(failure).toMatchObject({ code: 'builder-failed' })
    expect((failure as Error).message).toContain('could not read the folder')
    expect(graph.getLiveCollections()).toHaveLength(0)
  })
})

describe('failures from the desktop app', () => {
  test.each<[string, DesignSystemErrorCode]>([
    ['no-folder', 'no-folder'],
    ['no-css', 'no-css'],
    ['builder-missing: cargo is not installed.', 'builder-missing'],
    ['builder-failed: boom\nsecond line', 'builder-failed'],
    ['brand-not-found: acme', 'brand-not-found'],
    ['unavailable: The design systems folder x cannot be read', 'unavailable'],
    ['something else entirely', 'unavailable'],
    ['', 'unavailable']
  ])('%j is %s', (message, code) => {
    expect(hostError(message).code).toBe(code)
  })

  test('keeps the detail after the code', () => {
    expect(hostError('builder-failed: line one\nline two').message).toContain('line two')
    expect(hostError(new Error('brand-not-found: acme')).code).toBe('brand-not-found')
  })
})
