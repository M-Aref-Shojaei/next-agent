import { describe, expect, test } from 'bun:test'

import { createSSEParser } from '@/app/directions/sse'

describe('server-sent events', () => {
  test('joins data lines and names unnamed events message', () => {
    const parser = createSSEParser()
    expect(parser.push('data: one\ndata:two\n\n')).toEqual([
      { event: 'message', data: 'one\ntwo', id: null }
    ])
  })

  test('waits for the blank line, across chunks and a CRLF split in two', () => {
    const parser = createSSEParser()
    expect(parser.push('event: end\r')).toEqual([])
    expect(parser.push('\ndata: {"status"')).toEqual([])
    expect(parser.push(':"succeeded"}\r\n\r\n')).toEqual([
      { event: 'end', data: '{"status":"succeeded"}', id: null }
    ])
  })

  test('skips comments and events without data, and keeps the last id', () => {
    const parser = createSSEParser()
    const events = parser.push(': ping\n\nid: 4\nevent: noop\n\nid: 5\ndata: x\n\n')
    expect(events).toEqual([{ event: 'message', data: 'x', id: '5' }])
    expect(parser.lastEventId).toBe('5')
  })

  test('a reset drops the broken connection’s half event and keeps the last id', () => {
    const parser = createSSEParser()
    parser.push('id: 4\ndata: whole\n\nid: 5\ndata: ha')
    parser.reset()
    expect(parser.lastEventId).toBe('5')
    expect(parser.push('data: fresh\n\n')).toEqual([{ event: 'message', data: 'fresh', id: '5' }])
  })
})
