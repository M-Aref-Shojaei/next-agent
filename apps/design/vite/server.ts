import { resolve } from 'node:path'

import { normalizePath, type ServerOptions } from 'vite'

const WATCHED_MARKDOWN_ROOTS = ['/src/', '/packages/core/src/', '/packages/vue/src/']

function ignoreMarkdownOutsideSource(path: string): boolean {
  const normalized = normalizePath(path)
  if (!normalized.endsWith('.md')) return false
  return !WATCHED_MARKDOWN_ROOTS.some((root) => normalized.includes(root))
}

export const WATCH_IGNORED = [
  '**/desktop/**',
  '**/packages/cli/**',
  '**/packages/mcp/**',
  '**/packages/docs/**',
  '**/tests/**',
  '**/.github/**',
  '**/.pi/**',
  ignoreMarkdownOutsideSource
]

function hmrOptions(host: string | undefined, hmrURL: string | undefined): ServerOptions['hmr'] {
  if (!hmrURL) return host ? { protocol: 'ws', host, port: 1421 } : undefined
  const url = new URL(hmrURL)
  const secure = url.protocol === 'https:'
  return {
    protocol: secure ? 'wss' : 'ws',
    host: url.hostname,
    clientPort: Number(url.port || (secure ? 443 : 80))
  }
}

/** Where the browser dev build reaches the Open Design server named by `VITE_OPEN_DESIGN_URL`. */
export const OPEN_DESIGN_DEV_PATH = '/open-design'

/** Methods that only read, which a terminal may send without an `Origin`. */
const READ_METHODS = new Set(['GET', 'HEAD'])

/** Whether a peer address is this machine: `127.0.0.0/8`, `::1`, or IPv4 loopback mapped to IPv6. */
function isLoopback(address: string | undefined): boolean {
  if (!address) return false
  const ipv4 = address.startsWith('::ffff:') ? address.slice('::ffff:'.length) : address
  return ipv4.startsWith('127.') || address === '::1'
}

/**
 * Forwards `OPEN_DESIGN_DEV_PATH` to a local Open Design server. Its API answers no cross-origin
 * request that carries a token, so the dev page reaches it from its own origin. The proxy adds the
 * token, which so stays out of the page, and refuses calls from any other site's page and from
 * any other machine, since the server sees every forwarded call as a direct local client.
 */
export function openDesignProxy(
  target: string | undefined,
  token: string | undefined
): ServerOptions['proxy'] {
  if (!target) return undefined
  return {
    [OPEN_DESIGN_DEV_PATH]: {
      target,
      changeOrigin: true,
      rewrite: (path) => path.slice(OPEN_DESIGN_DEV_PATH.length),
      bypass: (request, response) => {
        // With `TAURI_DEV_HOST` the dev server listens on the network, and this proxy adds the
        // token: only this machine may use it. A call that changes something must come from the
        // dev page itself; a read may also come from a terminal, which sends no `Origin`.
        // `Host` is checked against the allowed hosts by Vite before any proxy runs, which stops
        // DNS rebinding. A browser marks every request with `Sec-Fetch-Site`, so a page of another
        // site is refused even for a GET it makes without an `Origin`, such as an image.
        const origin = request.headers.origin
        const sameOrigin = origin === `http://${request.headers.host}`
        const site = request.headers['sec-fetch-site']
        const allowed =
          isLoopback(request.socket.remoteAddress) &&
          (site === undefined || site === 'same-origin' || site === 'none') &&
          (sameOrigin || (!origin && READ_METHODS.has(request.method ?? 'GET')))
        if (allowed) return undefined
        response?.writeHead(403).end()
        return false
      },
      configure: (proxy) => {
        proxy.on('proxyReq', (request) => {
          request.removeHeader('origin')
          if (token) request.setHeader('authorization', `Bearer ${token}`)
        })
      }
    }
  }
}

/**
 * `hmrURL` is the server's own public address, for pages another server serves: the Cloud server
 * forwards their files here in `cloud:dev` but not WebSockets, so updates connect here directly.
 */
export function createDevServerOptions(
  host: string | undefined,
  rootDir: string,
  hmrURL?: string,
  openDesign: { url?: string; token?: string } = {}
): ServerOptions {
  return {
    proxy: openDesignProxy(openDesign.url, openDesign.token),
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: hmrOptions(host, hmrURL),
    // Vite forwards browser logs to the terminal when an agent starts it. Vue warnings carry the
    // component's props, and serializing the editor state behind them freezes the tab, so only
    // errors are forwarded.
    forwardConsole: { unhandledErrors: true, logLevels: ['error'] },
    watch: {
      // Ignore nested checkouts, not an active checkout whose own path contains .worktrees.
      ignored: [...WATCH_IGNORED, `${normalizePath(resolve(rootDir, '.worktrees'))}/**`]
    }
  }
}
