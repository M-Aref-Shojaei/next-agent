// Ported from Next Agent's `crates/design/src/sandbox.rs` (itself adapted from Open Design,
// Apache-2.0: apps/web/src/components/FileViewer.tsx and
// apps/daemon/src/live-artifacts/http-helpers.ts). Changes: the frame allows scripts, as the
// directions panel asks, so the policy allows inline script. The policy stops fetches and
// loads; it cannot stop a script navigating its own frame elsewhere, which the opaque origin
// keeps away from the editor and its data.

/**
 * `sandbox` for direction previews: scripts run in an opaque origin, never the editor's (no
 * `allow-same-origin`), with no forms, popups, top navigation, or downloads.
 */
export const PREVIEW_SANDBOX = 'allow-scripts'

/** The policy that goes first in every preview: no fetches or loads beyond the page itself. */
export const PREVIEW_CSP = [
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline'",
  'img-src data: blob:',
  'font-src data:',
  'media-src data: blob:',
  "connect-src 'none'",
  "base-uri 'none'",
  "form-action 'none'"
].join('; ')

const PREFETCH_RELS = [
  'prefetch',
  'preconnect',
  'dns-prefetch',
  'preload',
  'prerender',
  'modulepreload'
]

/** The end of the tag starting at `start`, past its `>`, skipping quoted attribute values. */
export function tagEnd(lower: string, start: number): number {
  let quote: string | null = null
  for (let i = start; i < lower.length; i++) {
    const ch = lower[i]
    if (quote) {
      if (ch === quote) quote = null
    } else if (ch === '"' || ch === "'") quote = ch
    else if (ch === '>') return i + 1
  }
  return lower.length
}

/**
 * Drops what could navigate or reach out before or around the policy: every
 * `<meta http-equiv>` (refresh, and the author's own policy), `<base>`, prefetching `<link>`s,
 * and the author's doctype.
 */
function stripReachingTags(html: string): string {
  const lower = html.toLowerCase()
  let out = ''
  let i = 0
  for (let start = lower.indexOf('<', i); start >= 0; start = lower.indexOf('<', i)) {
    out += html.slice(i, start)
    const end = tagEnd(lower, start)
    const tag = lower.slice(start, end)
    const name = /^<(!?[a-z0-9]*)/.exec(tag)?.[1] ?? ''
    const drop =
      name === 'base' ||
      name === '!doctype' ||
      (name === 'meta' && tag.includes('http-equiv')) ||
      (name === 'link' && PREFETCH_RELS.some((rel) => tag.includes(rel)))
    if (!drop) out += html.slice(start, end)
    i = end
  }
  return out + html.slice(i)
}

/**
 * A direction's HTML for `srcdoc`: our `<head>` comes first with the policy, so nothing the
 * author's markup holds can load before the policy exists; the parser merges the author's
 * `<html>` and `<head>` into it.
 */
export function previewDocument(html: string): string {
  return (
    '<!doctype html><html><head><meta charset="utf-8">' +
    `<meta http-equiv="Content-Security-Policy" content="${PREVIEW_CSP}">` +
    '<meta name="viewport" content="width=device-width, initial-scale=1"></head>' +
    stripReachingTags(html)
  )
}
