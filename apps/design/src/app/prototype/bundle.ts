import { previewDocument, tagEnd } from '@/app/directions/preview'

import { PLAYER_MESSAGE_SOURCE } from './navigation'
import type { Prototype, PrototypeFile } from './types'

/**
 * Turns a prototype's files into pages one sandboxed frame can show. The frame takes one page at
 * a time (`srcdoc`), so a link between screens cannot be followed by the browser, which would
 * look for a file nobody serves. Each link is rewritten to name its screen, and a small script
 * in the page tells the player, which swaps the page. Links to anywhere else are made dead.
 */

export type Link =
  /** Another screen of the prototype, by file name. */
  | { kind: 'screen'; name: string }
  /** A place in the same page. */
  | { kind: 'anchor' }
  /** An address outside the prototype, or a file it does not have. */
  | { kind: 'blocked' }

export interface PlayerScreen {
  name: string
  title: string
  /** The page with the project's styles and scripts in it and its own links, for a canvas import. */
  html: string
  /** The page for the frame: the preview policy, rewritten links, and the navigation script. */
  srcdoc: string
}

export interface PlayerBundle {
  entry: string
  screens: PlayerScreen[]
}

const HTML_FILE = /\.html?$/i
const SCHEME = /^[a-z][a-z0-9+.-]*:/i

/** Folds `.` and `..` into `segments`; null when a path climbs out of the prototype. */
function fold(segments: readonly string[]): string[] | null {
  const out: string[] = []
  for (const part of segments) {
    if (part === '' || part === '.') continue
    if (part === '..') {
      if (out.pop() === undefined) return null
    } else out.push(part)
  }
  return out
}

function decode(path: string): string {
  try {
    return decodeURIComponent(path)
  } catch {
    return path
  }
}

/**
 * The file in `names` that an address inside `from` means: its path from the file's folder, or
 * from the root when it starts with `/`, with the `.html` a page may leave out and the
 * `index.html` a folder stands for. Null when there is none.
 */
export function resolveFileName(
  from: string,
  address: string,
  names: ReadonlySet<string>
): string | null {
  const path = decode(address.trim().split(/[?#]/, 1)[0])
  if (path === '' || SCHEME.test(path) || path.startsWith('//')) return null
  const base = path.startsWith('/') ? [] : from.split('/').slice(0, -1)
  const folded = fold([...base, ...path.split('/')])
  if (!folded || folded.length === 0) return null
  const joined = folded.join('/')
  const candidates = path.endsWith('/')
    ? [`${joined}/index.html`]
    : [joined, `${joined}.html`, `${joined}/index.html`]
  return candidates.find((candidate) => names.has(candidate)) ?? null
}

/** Where a link in the page `from` goes, given the names of the prototype's screens. */
export function resolveLink(from: string, href: string, screens: ReadonlySet<string>): Link {
  const address = href.trim()
  if (address.startsWith('#')) return { kind: 'anchor' }
  const name = resolveFileName(from, address, screens)
  return name ? { kind: 'screen', name } : { kind: 'blocked' }
}

/** The value of attribute `name` in a tag, or null. */
function attribute(tag: string, name: string): string | null {
  const match = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, 'i').exec(tag)
  return match ? match[1] || match[2] || match[3] || '' : null
}

function withoutAttributes(tag: string, names: readonly string[]): string {
  let out = tag
  for (const name of names)
    out = out.replace(
      new RegExp(`\\s${name}(?:\\s*=\\s*(?:"[^"]*"|'[^']*'|[^\\s"'>]+))?`, 'gi'),
      ''
    )
  return out
}

function escapeAttribute(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
}

/** The end of the raw text of a `script` or `style` element that starts at `from`. */
function rawTextEnd(lower: string, name: string, from: number): number {
  const close = lower.indexOf(`</${name}`, from)
  return close === -1 ? lower.length : close
}

/**
 * Walks the tags of `html`, never its comments or the code inside `script` and `style`, and
 * replaces each tag with what `replace` returns for it (or keeps it when that is null).
 */
function mapTags(
  html: string,
  replace: (tag: string, name: string) => string | null,
  rewriteScript?: (code: string) => string
): string {
  const lower = html.toLowerCase()
  let out = ''
  let i = 0
  for (let start = lower.indexOf('<', i); start >= 0; start = lower.indexOf('<', i)) {
    out += html.slice(i, start)
    if (lower.startsWith('<!--', start)) {
      const close = lower.indexOf('-->', start + 4)
      i = close === -1 ? lower.length : close + 3
      out += html.slice(start, i)
      continue
    }
    const end = tagEnd(lower, start)
    const tag = html.slice(start, end)
    const name = /^<([a-z][a-z0-9]*)/.exec(tag.toLowerCase())?.[1] ?? ''
    out += replace(tag, name) ?? tag
    i = end
    if (name === 'script' || name === 'style') {
      const rawEnd = rawTextEnd(lower, name, i)
      const code = html.slice(i, rawEnd)
      out += name === 'script' && rewriteScript && isJavaScript(tag) ? rewriteScript(code) : code
      i = rawEnd
    }
  }
  return out + html.slice(i)
}

function isJavaScript(tag: string): boolean {
  const type = attribute(tag, 'type')
  return type === null || type === '' || /javascript|ecmascript|module/i.test(type)
}

const LOCATION_OWNER = String.raw`(?:(?:window|self|top|parent|document)\s*\.\s*)?`
const LOCATION_ASSIGN = new RegExp(
  String.raw`(?<![\w$.])(?<!\b(?:let|const|var)\s+)${LOCATION_OWNER}location(?:\s*\.\s*href)?(\s*)=(?!=)`,
  'g'
)
const LOCATION_CALL = new RegExp(
  String.raw`(?<![\w$.])${LOCATION_OWNER}location\s*\.\s*(assign|replace)(?=\s*\()`,
  'g'
)

/**
 * Sends the navigation a script starts (`location.href = x`, `location = x`, `location.assign(x)`,
 * `location.replace(x)`, on `window`, `self`, `top`, `parent` or `document` too) to `__odLoc`, which
 * asks the player. A browser cannot be made to report these, so the code is rewritten. Not
 * covered: a `location` held in another variable (a script's own `let`, `const` or `var location` is
 * left alone), `location['href']`, `location.href += x`,
 * computed names, `eval`, and text in a string or comment that looks like an assignment.
 */
export function rewriteNavigation(code: string): string {
  return code.replace(LOCATION_ASSIGN, '__odLoc.href$1=').replace(LOCATION_CALL, '__odLoc.$1')
}

const EVENT_ATTRIBUTE = /(\son[a-z]+\s*=\s*)(?:"([^"]*)"|'([^']*)')/gi

function rewriteEventAttributes(tag: string): string {
  return tag.replace(EVENT_ATTRIBUTE, (_match, head: string, double?: string, single?: string) =>
    double === undefined
      ? `${head}'${rewriteNavigation(single ?? '')}'`
      : `${head}"${rewriteNavigation(double)}"`
  )
}

/** Text that goes inside a `script` or `style` element, which it cannot close. */
function contained(text: string, name: 'script' | 'style'): string {
  return text.replace(new RegExp(`</(${name})`, 'gi'), '<\\/$1')
}

/** Puts the project's stylesheets and scripts into the page, as the frame has nothing to fetch. */
function inlineResources(file: PrototypeFile, files: ReadonlyMap<string, PrototypeFile>): string {
  const names = new Set(files.keys())
  const read = (address: string | null) => {
    const name = address ? resolveFileName(file.name, address, names) : null
    return name ? files.get(name)?.content : undefined
  }
  return mapTags(file.content, (tag, name) => {
    if (name === 'link' && /stylesheet/i.test(attribute(tag, 'rel') ?? '')) {
      const css = read(attribute(tag, 'href'))
      return css === undefined ? null : `<style>${contained(css, 'style')}</style>`
    }
    if (name === 'script') {
      const js = read(attribute(tag, 'src'))
      if (js === undefined) return null
      return `${withoutAttributes(tag, ['src'])}${contained(js, 'script')}`
    }
    return null
  })
}

function rewriteLinks(html: string, from: string, screens: ReadonlySet<string>): string {
  return mapTags(
    html,
    (tag, name) => {
      if (name !== 'a' && name !== 'area') return rewriteEventAttributes(tag)
      const href = attribute(tag, 'href')
      if (href === null) return rewriteEventAttributes(tag)
      const link = resolveLink(from, href, screens)
      if (link.kind === 'anchor')
        return rewriteEventAttributes(withoutAttributes(tag, ['target', 'ping', 'download']))
      const open = `<${name}`
      const rest = withoutAttributes(tag, ['href', 'target', 'ping', 'download']).slice(open.length)
      const marker =
        link.kind === 'screen'
          ? `href="#" data-od-screen="${escapeAttribute(link.name)}"`
          : 'href="#" data-od-blocked'
      return rewriteEventAttributes(`${open} ${marker}${rest}`)
    },
    rewriteNavigation
  )
}

/** The links a page has that go to other screens, in the order they appear. */
function linkedScreens(file: PrototypeFile, screens: ReadonlySet<string>): string[] {
  const found: string[] = []
  mapTags(file.content, (tag, name) => {
    const href = name === 'a' || name === 'area' ? attribute(tag, 'href') : null
    const link = href === null ? null : resolveLink(file.name, href, screens)
    if (link?.kind === 'screen') found.push(link.name)
    return null
  })
  return found
}

function htmlNames(prototype: Prototype): string[] {
  return prototype.files.map((file) => file.name).filter((name) => HTML_FILE.test(name))
}

/**
 * The screens of a prototype, entry first, then the ones its links reach, nearest first, then
 * any page nothing links to, by name.
 */
export function orderScreens(prototype: Prototype): string[] {
  const names = htmlNames(prototype).toSorted()
  const known = new Set(names)
  if (names.length === 0) return []
  const entry = known.has(prototype.entry)
    ? prototype.entry
    : (names.find((name) => /(^|\/)index\.html?$/i.test(name)) ?? names[0])
  const files = new Map(prototype.files.map((file) => [file.name, file]))
  const order = [entry]
  const seen = new Set(order)
  for (const name of order) {
    const file = files.get(name)
    if (!file) continue
    for (const next of linkedScreens(file, known)) {
      if (seen.has(next)) continue
      seen.add(next)
      order.push(next)
    }
  }
  return [...order, ...names.filter((name) => !seen.has(name))]
}

/** The text of a page's `<title>`, or undefined. */
export function htmlTitle(html: string): string | undefined {
  return /<title[^>]*>([^<]*)<\/title>/i.exec(html)?.[1]?.trim() || undefined
}

function screenTitle(name: string, html: string): string {
  const title = htmlTitle(html)
  if (title) return title
  return (name.split('/').at(-1) ?? name).replace(HTML_FILE, '')
}

/**
 * Runs first in every screen. A link to another screen, or a script that sets the location (see
 * `rewriteNavigation`), asks the player to show it; any other link, and a form, does nothing. The player checks the name, so this is a request, not a command.
 */
const NAVIGATION_SCRIPT = `<script>
var __odLoc = (function () {
  function go(href) {
    parent.postMessage({ source: '${PLAYER_MESSAGE_SOURCE}', type: 'navigate', href: String(href) }, '*');
  }
  return { assign: go, replace: go, set href(href) { go(href); }, get href() { return ''; } };
})();
addEventListener('click', function (event) {
  var target = event.target;
  var link = target && target.closest ? target.closest('a,area') : null;
  if (!link) return;
  var screen = link.getAttribute('data-od-screen');
  var href = link.getAttribute('href') || '';
  if (screen) {
    event.preventDefault();
    parent.postMessage({ source: '${PLAYER_MESSAGE_SOURCE}', type: 'navigate', screen: screen }, '*');
  } else if (href.charAt(0) !== '#' || link.hasAttribute('data-od-blocked')) {
    event.preventDefault();
  }
}, true);
addEventListener('submit', function (event) { event.preventDefault(); }, true);
</script>`

const bundles = new WeakMap<Prototype, PlayerBundle>()

/** The pages of a prototype for the player, in screen order; bundled once per prototype. */
export function bundlePrototype(prototype: Prototype): PlayerBundle {
  let bundle = bundles.get(prototype)
  if (!bundle) {
    bundle = buildBundle(prototype)
    bundles.set(prototype, bundle)
  }
  return bundle
}

function buildBundle(prototype: Prototype): PlayerBundle {
  const order = orderScreens(prototype)
  const files = new Map(prototype.files.map((file) => [file.name, file]))
  const known = new Set(order)
  const screens = order.flatMap((name): PlayerScreen[] => {
    const file = files.get(name)
    if (!file) return []
    const html = inlineResources(file, files)
    return [
      {
        name,
        title: screenTitle(name, html),
        html,
        srcdoc: previewDocument(NAVIGATION_SCRIPT + rewriteLinks(html, name, known))
      }
    ]
  })
  return { entry: order[0] ?? '', screens }
}
