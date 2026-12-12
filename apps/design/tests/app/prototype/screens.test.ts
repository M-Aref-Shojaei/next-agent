import { describe, expect, test } from 'bun:test'

import { toUint8Array } from 'js-base64'

import { SceneGraph } from '@open-pencil/scene-graph'

import { prototypeMessage } from '@/app/prototype/prompts'
import { exportScreens, MAX_SCREENS, restoreImages, ScreensError } from '@/app/prototype/screens'

/** A 1×1 PNG, so the export writes it as an image file. */
const PNG = toUint8Array(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
)

function screen(graph: SceneGraph, name: string, text: string) {
  const frame = graph.createNode('FRAME', graph.getPages()[0].id, {
    name,
    width: 390,
    height: 844,
    layoutMode: 'VERTICAL'
  })
  graph.createNode('TEXT', frame.id, { name: 'Title', text })
  return frame
}

function withPhoto(graph: SceneGraph, parent: string, bytes = PNG, hash = 'b'.repeat(40)) {
  graph.images.set(hash, bytes)
  graph.createNode('RECTANGLE', parent, {
    name: 'Photo',
    width: 80,
    height: 60,
    fills: [
      {
        type: 'IMAGE',
        imageHash: hash,
        imageScaleMode: 'FILL',
        color: { r: 0, g: 0, b: 0, a: 1 },
        opacity: 1,
        visible: true
      }
    ]
  })
}

async function refusal(run: () => Promise<unknown>): Promise<string> {
  try {
    await run()
  } catch (error) {
    if (error instanceof ScreensError) return error.code
    throw error
  }
  return 'none thrown'
}

describe('exportScreens', () => {
  test('makes each selected layer a page, the first as index.html, others named after their layers', async () => {
    const graph = new SceneGraph()
    const login = screen(graph, 'Log in', 'Welcome back')
    const home = screen(graph, 'Home', 'Your orders')
    const again = screen(graph, 'Home', 'Second home')
    const { screens } = await exportScreens(graph, [login.id, home.id, again.id])
    expect(screens.map(({ file, name }) => [file, name])).toEqual([
      ['index.html', 'Log in'],
      ['home.html', 'Home'],
      ['home-2.html', 'Home']
    ])
    expect(screens[0].html).toContain('Welcome back')
    expect(screens[1].html).toContain('Your orders')
  })

  test('keeps images out of the pages under their paths, with their data URLs aside', async () => {
    const graph = new SceneGraph()
    const home = screen(graph, 'Home', 'Hi')
    withPhoto(graph, home.id)
    const { screens, images } = await exportScreens(graph, [home.id])
    const paths = Object.keys(images)
    expect(paths).toHaveLength(1)
    expect(screens[0].html).toContain(paths[0])
    expect(screens[0].html).not.toContain('data:image')
    expect(images[paths[0]]).toStartWith('data:image/png;base64,')
  })

  test('gives each screen its own image paths, so two screens never share one', async () => {
    const graph = new SceneGraph()
    const a = screen(graph, 'Home', 'A')
    const b = screen(graph, 'Detail', 'B')
    const other = PNG.slice()
    other[other.length - 5] ^= 1
    withPhoto(graph, a.id)
    withPhoto(graph, b.id, other, 'c'.repeat(40))
    const { screens, images } = await exportScreens(graph, [a.id, b.id])
    const paths = Object.keys(images)
    expect(paths).toHaveLength(2)
    expect(screens[0].html).toContain(paths.find((path) => path.includes('index-')))
    expect(screens[1].html).toContain(paths.find((path) => path.includes('detail-')))
    expect(new Set(Object.values(images)).size).toBe(2)
  })

  test('refuses no selection and more screens than one request carries', async () => {
    const graph = new SceneGraph()
    const ids = Array.from({ length: MAX_SCREENS + 1 }, (_, i) => screen(graph, `S${i}`, 'x').id)
    expect(await refusal(() => exportScreens(graph, []))).toBe('none')
    expect(await refusal(() => exportScreens(graph, ids))).toBe('too-many')
    expect(await refusal(() => exportScreens(graph, ['missing']))).toBe('empty')
  })
})

describe('restoreImages', () => {
  test('puts each image path back as its data URL in every text file', () => {
    const files = [
      {
        name: 'index.html',
        content: '<img src="assets/a.png"><img src="assets/a.png">'
      },
      { name: 'style.css', content: 'body{background:url(assets/ab.png)}' }
    ]
    const restored = restoreImages(files, {
      'assets/a.png': 'data:image/png;base64,AAA',
      'assets/ab.png': 'data:image/png;base64,BBB'
    })
    expect(restored[0].content).toBe(
      '<img src="data:image/png;base64,AAA"><img src="data:image/png;base64,AAA">'
    )
    expect(restored[1].content).toBe('body{background:url(data:image/png;base64,BBB)}')
    expect(restoreImages(files, {})).toEqual(files)
    expect(
      restoreImages([{ name: 'a.html', content: '<img src="./assets/a.png">' }], {
        'assets/a.png': 'data:image/png;base64,AAA'
      })[0].content
    ).toBe('<img src="data:image/png;base64,AAA">')
  })
})

describe('prototypeMessage with screens', () => {
  const screens = [
    { file: 'index.html', name: 'Log in', html: '<div>Welcome back</div>' },
    {
      file: 'home.html',
      name: 'Home',
      html: '<div>Your orders <img src="assets/p.png"></div>'
    }
  ]

  test('asks to link these screens as they are, one file each, keeping image paths', () => {
    const message = prototypeMessage({
      brief: 'Log in goes to Home',
      platform: 'mobile',
      designMd: null,
      seedHtml: null,
      screens
    })
    expect(message).toContain('Log in goes to Home')
    expect(message).toContain('index.html')
    expect(message).toContain('home.html')
    expect(message).toContain('<div>Welcome back</div>')
    expect(message).toContain('assets/p.png')
    expect(message).toMatch(/keep.*exactly/i)
    expect(message).not.toContain('3 to 6 screens')
  })

  test('stays within the message budget however large the screens are', () => {
    const big = Array.from({ length: 8 }, (_, i) => ({
      file: `s${i}.html`,
      name: `S${i}`,
      html: 'x'.repeat(100_000)
    }))
    const message = prototypeMessage({
      brief: 'b',
      platform: 'web',
      designMd: null,
      seedHtml: null,
      screens: big
    })
    expect(message.length).toBeLessThan(200_000)
  })
})
