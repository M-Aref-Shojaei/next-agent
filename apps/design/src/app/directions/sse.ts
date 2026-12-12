/** One server-sent event: its name (`message` when the stream names none), data, and id. */
export interface ServerSentEvent {
  event: string
  data: string
  id: string | null
}

/**
 * Reads a `text/event-stream` as it arrives, as the HTML standard's parser does: lines end with
 * LF, CR, or CRLF, a blank line dispatches the event, `data` lines join with a line feed, a
 * comment line starts with a colon, and one space after a field's colon is dropped. Each `push`
 * returns the events its text completed; text after the last blank line waits for the next.
 */
export function createSSEParser() {
  let buffer = ''
  let event = ''
  let data: string[] = []
  let id: string | null = null
  let hasData = false

  function field(line: string): ServerSentEvent | null {
    if (line === '') {
      const done = hasData ? { event: event || 'message', data: data.join('\n'), id } : null
      event = ''
      data = []
      hasData = false
      return done
    }
    if (line.startsWith(':')) return null
    const colon = line.indexOf(':')
    const name = colon === -1 ? line : line.slice(0, colon)
    let value = colon === -1 ? '' : line.slice(colon + 1)
    if (value.startsWith(' ')) value = value.slice(1)
    if (name === 'event') event = value
    else if (name === 'data') {
      data.push(value)
      hasData = true
    } else if (name === 'id' && !value.includes('\0')) id = value
    return null
  }

  return {
    push(text: string): ServerSentEvent[] {
      buffer += text
      const events: ServerSentEvent[] = []
      for (;;) {
        const match = /\r\n|\r|\n/.exec(buffer)
        // A CR at the very end may be the first half of a CRLF still on its way.
        if (!match || (match[0] === '\r' && match.index === buffer.length - 1)) break
        const line = buffer.slice(0, match.index)
        buffer = buffer.slice(match.index + match[0].length)
        const done = field(line)
        if (done) events.push(done)
      }
      return events
    },
    /**
     * Drops a broken connection's unfinished line and event, keeping the last event id, so a
     * reconnected stream starts clean.
     */
    reset() {
      buffer = ''
      event = ''
      data = []
      hasData = false
    },
    /** The id of the last event, which a reconnect sends as `Last-Event-ID`. */
    get lastEventId(): string | null {
      return id
    }
  }
}
