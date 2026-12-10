import { expect, test } from 'bun:test'
import { IncomingMessage, ServerResponse } from 'node:http'
import { Socket } from 'node:net'

import { OPEN_DESIGN_DEV_PATH, openDesignProxy } from '#vite-config/server'

function proxyFor(target?: string) {
  const proxy = openDesignProxy(target, 'secret')
  return proxy?.[OPEN_DESIGN_DEV_PATH]
}

function bypass(origin: string | undefined) {
  const options = proxyFor('http://127.0.0.1:9')
  if (!options || typeof options === 'string' || !options.bypass) throw new Error('no bypass')
  const request = new IncomingMessage(new Socket())
  request.headers = { host: 'localhost:1420', origin }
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
