import { expect, test } from 'bun:test'
import { IncomingMessage, ServerResponse } from 'node:http'
import { Socket } from 'node:net'

import { OPEN_DESIGN_DEV_PATH, openDesignProxy } from '#vite-config/server'

function proxyFor(target?: string) {
  const proxy = openDesignProxy(target, 'secret')
  return proxy?.[OPEN_DESIGN_DEV_PATH]
}

function bypass(
  origin: string | undefined,
  {
    method = 'GET',
    peer = '127.0.0.1',
    site
  }: { method?: string; peer?: string; site?: string } = {}
) {
  const options = proxyFor('http://127.0.0.1:9')
  if (!options || typeof options === 'string' || !options.bypass) throw new Error('no bypass')
  const socket = new Socket()
  Object.defineProperty(socket, 'remoteAddress', { value: peer })
  const request = new IncomingMessage(socket)
  request.method = method
  request.headers = { host: 'localhost:1420', origin, 'sec-fetch-site': site }
  const response = new ServerResponse(request)
  const result = options.bypass(request, response, options)
  return { result, status: response.headersSent ? response.statusCode : null }
}

test('no Open Design proxy without a server', () => {
  expect(openDesignProxy(undefined, undefined)).toBeUndefined()
})

test('forwards the dev page and direct calls, and strips the path', () => {
  const options = proxyFor('http://127.0.0.1:9')
  if (!options || typeof options === 'string') throw new Error('no proxy')
  expect(options.rewrite?.(`${OPEN_DESIGN_DEV_PATH}/api/agents`)).toBe('/api/agents')
  expect(bypass('http://localhost:1420').result).toBeUndefined()
  expect(bypass(undefined).result).toBeUndefined()
})

test('refuses a call from another site’s page', () => {
  expect(bypass('https://example.com')).toEqual({ result: false, status: 403 })
})

test('refuses a peer that is not on this machine, whatever it sends', () => {
  // With TAURI_DEV_HOST the dev server listens on the network; the proxy adds the token.
  for (const peer of ['192.168.1.20', '10.0.0.3', 'fe80::1', '::ffff:192.168.1.20']) {
    expect(bypass(undefined, { peer })).toEqual({ result: false, status: 403 })
    expect(bypass('http://localhost:1420', { peer, method: 'POST' })).toEqual({
      result: false,
      status: 403
    })
  }
})

test('takes loopback peers over IPv4, IPv6, and mapped IPv4', () => {
  for (const peer of ['127.0.0.1', '127.0.0.2', '::1', '::ffff:127.0.0.1'])
    expect(bypass('http://localhost:1420', { peer }).result).toBeUndefined()
})

test('a call that changes something needs the dev page as its origin', () => {
  expect(bypass(undefined, { method: 'POST' })).toEqual({ result: false, status: 403 })
  expect(bypass(undefined, { method: 'DELETE' })).toEqual({ result: false, status: 403 })
  expect(bypass('null', { method: 'POST' })).toEqual({ result: false, status: 403 })
  expect(bypass('http://localhost:1420', { method: 'POST' }).result).toBeUndefined()
  // Reads still work from a terminal, without an Origin.
  expect(bypass(undefined, { method: 'GET' }).result).toBeUndefined()
  expect(bypass(undefined, { method: 'HEAD' }).result).toBeUndefined()
})

test('refuses another site’s page even for a GET without an Origin, such as an image', () => {
  expect(bypass(undefined, { site: 'cross-site' })).toEqual({ result: false, status: 403 })
  expect(bypass(undefined, { site: 'same-site' })).toEqual({ result: false, status: 403 })
  expect(bypass(undefined, { site: 'same-origin' }).result).toBeUndefined()
  expect(bypass(undefined, { site: 'none' }).result).toBeUndefined()
})
