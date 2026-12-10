/** A request the fake daemon received: method, path with query, headers that matter, JSON body. */
export interface ReceivedRequest {
  method: string
  path: string
  authorization: string | null
  lastEventId: string | null
  body: unknown
}

type Handler = (request: Request, url: URL, body: unknown) => Response | Promise<Response>

/**
 * An HTTP server on a random loopback port that answers the Open Design routes a test gives it
 * and records every request, for the directions client.
 */
export function fakeDaemon(routes: Record<string, Handler>) {
  const received: ReceivedRequest[] = []
  const server = Bun.serve({
    port: 0,
    hostname: '127.0.0.1',
    async fetch(request) {
      const url = new URL(request.url)
      const text = request.method === 'GET' ? '' : await request.text()
      let body: unknown = null
      if (text) body = JSON.parse(text)
      received.push({
        method: request.method,
        path: url.pathname + url.search,
        authorization: request.headers.get('authorization'),
        lastEventId: request.headers.get('last-event-id'),
        body
      })
      const handler = routes[`${request.method} ${url.pathname}`]
      if (!handler) return Response.json({ error: { code: 'NOT_FOUND' } }, { status: 404 })
      return handler(request, url, body)
    }
  })
  return {
    url: `http://127.0.0.1:${server.port}`,
    received,
    stop: () => server.stop(true)
  }
}

/** An SSE body that sends `chunks` and then ends, or stays open when `hold` is set. */
export function sseResponse(chunks: string[], options: { hold?: boolean } = {}): Response {
  const encoder = new TextEncoder()
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk))
      if (!options.hold) controller.close()
    }
  })
  return new Response(stream, { headers: { 'content-type': 'text/event-stream' } })
}
