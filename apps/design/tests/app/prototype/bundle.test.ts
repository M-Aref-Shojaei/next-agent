import { describe, expect, test } from 'bun:test'

import { PREVIEW_CSP, PREVIEW_SANDBOX } from '@/app/directions/preview'
import {
  bundlePrototype,
  orderScreens,
  resolveLink,
  rewriteNavigation
} from '@/app/prototype/bundle'
import type { Prototype } from '@/app/prototype/types'

const SCRIPT_URL = ['javascript', 'alert(1)'].join(':')

const INDEX = `<!doctype html><html><head><title>Home</title>
<link rel="stylesheet" href="style.css">
<base href="https://evil.test/">
<meta http-equiv="refresh" content="0;url=https://evil.test/">
</head><body>
<a id="a1" href="detail.html">Detail</a>
<a id="a2" href="https://evil.test/x" target="_blank">Out</a>
<a id="a3" href="#top">Top</a>
<a id="a4" href="missing.html">Gone</a>
<a id="a5" href='//evil.test/y'>Protocol-relative</a>
<a id="a6" href="${SCRIPT_URL}">Script</a>
<a id="a7" href="sub/more.html#x">More</a>
<script src="app.js"></script>
</body></html>`

const DETAIL = `<html><head><title>Detail page</title></head><body>
<a href="index.html?from=detail#a">Back</a><a href="/index.html">Root</a></body></html>`

const MORE = `<html><body><a href="../index.html">Up</a><a href="./sibling.html">Next</a></body></html>`

function sample(): Prototype {
  return {
    title: 'Shop',
    platform: 'mobile',
    entry: 'index.html',
    files: [
      { name: 'unlinked.html', content: '<html><body>Alone</body></html>' },
      { name: 'sub/sibling.html', content: '<html><body>Sibling</body></html>' },
      { name: 'sub/more.html', content: MORE },
      { name: 'detail.html', content: DETAIL },
      { name: 'index.html', content: INDEX },
      { name: 'style.css', content: 'body{color:red}</style><b>x' },
      { name: 'app.js', content: 'window.x = "</script>"' }
    ]
  }
}

describe('prototype player bundle', () => {
  const bundle = bundlePrototype(sample())
  const doc = (name: string) => bundle.screens.find((screen) => screen.name === name)?.srcdoc ?? ''

  test('orders screens from the entry along their links, then the rest', () => {
    expect(bundle.entry).toBe('index.html')
    expect(bundle.screens.map((screen) => screen.name)).toEqual([
      'index.html',
      'detail.html',
      'sub/more.html',
      'sub/sibling.html',
      'unlinked.html'
    ])
    expect(orderScreens(sample()).at(0)).toBe('index.html')
  })

  test('takes a screen title from its <title>, else its file name', () => {
    expect(bundle.screens.map((screen) => screen.title)).toEqual([
      'Home',
      'Detail page',
      'more',
      'sibling',
      'unlinked'
    ])
  })

  test('rewrites links between screens so they never leave the player', () => {
    const index = doc('index.html')
    expect(index).toContain('data-od-screen="detail.html"')
    expect(index).toContain('data-od-screen="sub/more.html"')
    expect(index).not.toContain('href="detail.html"')
    expect(index).not.toContain('href="sub/more.html')
    expect(doc('detail.html').match(/data-od-screen="index\.html"/g)).toHaveLength(2)
    expect(doc('sub/more.html')).toContain('data-od-screen="index.html"')
    expect(doc('sub/more.html')).toContain('data-od-screen="sub/sibling.html"')
  })

  test('leaves no address that leaves the page', () => {
    const index = doc('index.html')
    expect(index).not.toContain('https://evil.test/x')
    expect(index).not.toContain('//evil.test/y')
    expect(index).not.toContain(SCRIPT_URL)
    expect(index).not.toContain('target=')
    expect(index).not.toContain('<base')
    expect(index).not.toContain('http-equiv="refresh"')
    expect(index).toContain('href="#top"')
    // Unknown and external links stay as dead links, which the player's script also stops.
    expect(index).toMatch(/<a href="#" data-od-blocked id="a4"/)
    expect(index).toMatch(/<a href="#" data-od-blocked id="a2"/)
  })

  test('carries the sandbox policy first and the navigation script that tells the player', () => {
    for (const screen of bundle.screens) {
      expect(screen.srcdoc.indexOf(PREVIEW_CSP)).toBeGreaterThan(0)
      const firstLink = screen.srcdoc.indexOf('<a ')
      if (firstLink !== -1) expect(screen.srcdoc.indexOf(PREVIEW_CSP)).toBeLessThan(firstLink)
      expect(screen.srcdoc).toContain("source: 'od-prototype'")
    }
    expect(PREVIEW_SANDBOX.split(/\s+/)).toEqual(['allow-scripts'])
  })

  test('puts the stylesheets and scripts of the project into the page', () => {
    const index = doc('index.html')
    expect(index).not.toContain('href="style.css"')
    expect(index).not.toContain('src="app.js"')
    expect(index).toContain('body{color:red}')
    expect(index).toContain('window.x =')
    // Neither file can close the element that holds it.
    expect(index).not.toContain('</style><b>x')
    expect(index.match(/<\/script>/g)?.length).toBe(index.match(/<script/g)?.length ?? Number.NaN)
  })

  test('keeps the original links in the HTML a canvas import reads', () => {
    const screen = bundle.screens.find((s) => s.name === 'index.html')
    expect(screen?.html).toContain('href="detail.html"')
    expect(screen?.html).toContain('body{color:red}')
    expect(screen?.html).not.toContain('od-prototype')
  })
})

describe('resolving a link', () => {
  const names = new Set(['index.html', 'a/b.html', 'a/c/d.html', 'about.html', 'docs/index.html'])
  const resolve = (from: string, href: string) => resolveLink(from, href, names)

  test.each([
    ['index.html', 'a/b.html', { kind: 'screen', name: 'a/b.html' }],
    ['a/b.html', '../index.html', { kind: 'screen', name: 'index.html' }],
    ['a/b.html', 'c/d.html?x=1#y', { kind: 'screen', name: 'a/c/d.html' }],
    ['a/b.html', '/about.html', { kind: 'screen', name: 'about.html' }],
    ['index.html', 'about', { kind: 'screen', name: 'about.html' }],
    ['index.html', 'docs/', { kind: 'screen', name: 'docs/index.html' }],
    ['a/b.html', './', { kind: 'blocked' }],
    ['index.html', '#top', { kind: 'anchor' }],
    ['index.html', '', { kind: 'blocked' }],
    ['index.html', 'https://example.com/a.html', { kind: 'blocked' }],
    ['index.html', 'mailto:me@example.com', { kind: 'blocked' }],
    ['index.html', '../../etc/passwd', { kind: 'blocked' }],
    ['index.html', 'nope.html', { kind: 'blocked' }]
  ] as const)('%s -> %s', (from, href, expected) => {
    expect(resolve(from, href)).toEqual(expected)
  })
})

describe('navigation a screen’s script starts', () => {
  test.each([
    ["location.href = 'b.html'", "__odLoc.href = 'b.html'"],
    ["window.location.href='b.html'", "__odLoc.href='b.html'"],
    ["document.location.href = 'b.html'", "__odLoc.href = 'b.html'"],
    ["self.location = 'b.html'", "__odLoc.href = 'b.html'"],
    ["location = 'b.html'", "__odLoc.href = 'b.html'"],
    ["location.assign('b.html')", "__odLoc.assign('b.html')"],
    ["window.location . replace ( 'b.html' )", "__odLoc.replace ( 'b.html' )"],
    ['go(); location.href = next', 'go(); __odLoc.href = next']
  ])('hands %s to the player', (before, after) => {
    expect(rewriteNavigation(before)).toBe(after)
  })

  test.each([
    'const here = location.href',
    'if (location.href == "x") {}',
    'if (location.pathname === "/") {}',
    'foo.location = 1',
    'el.location.href = 1',
    'mylocation = 1',
    'let location = 1',
    'const location = here',
    'var  location = here',
    'for (let location = 0; ; ) {}',
    'history.back()'
  ])('leaves %s alone', (code) => {
    expect(rewriteNavigation(code)).toBe(code)
  })

  const page = (body: string, name = 'index.html') =>
    bundlePrototype({
      title: 'T',
      platform: 'web',
      entry: 'index.html',
      files: [
        { name: 'index.html', content: `<html><body>${body}</body></html>` },
        { name: 'b.html', content: '<html><body>B</body></html>' }
      ]
    }).screens.find((screen) => screen.name === name)?.srcdoc ?? ''

  test('is rewritten in inline scripts, project scripts and event attributes', () => {
    const doc = page(
      `<button onclick="location.href='b.html'">Go</button>` +
        `<button onclick='window.location.assign("b.html")'>Go</button>` +
        `<script>document.querySelector('button').onclick = () => { location.href = 'b.html' }</script>`
    )
    expect(doc).toContain(`onclick="__odLoc.href='b.html'"`)
    expect(doc).toContain(`__odLoc.assign("b.html")`)
    expect(doc).toContain(`{ __odLoc.href = 'b.html' }`)
    expect(doc).not.toMatch(/(^|[^\w$.])location\s*(\.\s*href)?\s*=[^=]/)
  })

  test('is rewritten in a script file the page loads, and the canvas import keeps the original', () => {
    const prototype = {
      title: 'T',
      platform: 'web' as const,
      entry: 'index.html',
      files: [
        { name: 'index.html', content: '<html><body><script src="app.js"></script></body></html>' },
        { name: 'app.js', content: "location.href = 'b.html'" },
        { name: 'b.html', content: '<html><body>B</body></html>' }
      ]
    }
    const screen = bundlePrototype(prototype).screens[0]
    expect(screen.srcdoc).toContain("__odLoc.href = 'b.html'")
    expect(screen.html).toContain("location.href = 'b.html'")
    expect(screen.html).not.toContain('__odLoc')
  })

  test('defines the stand-in before any script of the page runs', () => {
    const doc = page(`<script>location.href = 'b.html'</script>`)
    expect(doc.indexOf('var __odLoc')).toBeGreaterThan(0)
    expect(doc.indexOf('var __odLoc')).toBeLessThan(doc.indexOf("__odLoc.href = 'b.html'"))
    expect(doc.indexOf(PREVIEW_CSP)).toBeLessThan(doc.indexOf('var __odLoc'))
  })

  test('asks the player, and nothing else, when the stand-in is used', () => {
    const doc = page(`<script>location.href = 'b.html'</script>`)
    const shim = /<script>([\s\S]*?)<\/script>/.exec(doc)?.[1] ?? ''
    const sent: unknown[] = []
    const run = new Function(
      'parent',
      'addEventListener',
      `${shim}\n__odLoc.href = 'b.html'; __odLoc.assign('c.html'); __odLoc.replace('d.html'); return __odLoc`
    )
    run({ postMessage: (data: unknown) => sent.push(data) }, () => undefined)
    expect(sent).toEqual([
      { source: 'od-prototype', type: 'navigate', href: 'b.html' },
      { source: 'od-prototype', type: 'navigate', href: 'c.html' },
      { source: 'od-prototype', type: 'navigate', href: 'd.html' }
    ])
  })
})
