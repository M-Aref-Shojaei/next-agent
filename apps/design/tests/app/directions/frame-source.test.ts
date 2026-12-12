import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'

import * as v from 'valibot'
import { effectScope, nextTick, ref } from 'vue'

import { repoPath } from '@open-pencil/test-support/paths'

import { usePreviewSource, type PreviewHost } from '@/app/directions/frame-source'
import { PREVIEW_CSP } from '@/app/directions/preview'

function fakeHost(options: { failPut?: boolean } = {}) {
  const docs = new Map<string, string>()
  const dropped: string[] = []
  const pending: Array<() => void> = []
  let next = 0
  let hold = false
  const host: PreviewHost = {
    put: (html) =>
      new Promise((resolve, reject) => {
        const finish = () => {
          if (options.failPut) return reject(new Error('refused'))
          const id = `id${++next}`
          docs.set(id, html)
          resolve(id)
        }
        if (hold) pending.push(finish)
        else finish()
      }),
    drop: async (id) => {
      dropped.push(id)
      docs.delete(id)
    },
    url: (id) => `odpreview://localhost/${id}`
  }
  return {
    host,
    docs,
    dropped,
    hold: () => (hold = true),
    release: () => {
      hold = false
      for (const finish of pending.splice(0)) finish()
    }
  }
}

function inScope<T>(make: () => T) {
  const scope = effectScope()
  const made = scope.run(make)
  if (made === undefined) throw new Error('scope did not run')
  return { scope, made }
}

const settle = async () => {
  for (let i = 0; i < 5; i++) await nextTick()
}

describe('preview frame source', () => {
  test('a browser binds srcdoc and no src', async () => {
    const doc = ref('<p>a</p>')
    const { scope, made: source } = inScope(() => usePreviewSource(() => doc.value, null))
    expect(source.value).toEqual({ src: undefined, srcdoc: '<p>a</p>' })
    doc.value = ''
    await settle()
    expect(source.value).toEqual({ src: undefined, srcdoc: undefined })
    scope.stop()
  })

  test('the desktop app frames the document from the preview origin and drops the old one', async () => {
    const fake = fakeHost()
    const doc = ref('<p>a</p>')
    const { scope, made: source } = inScope(() => usePreviewSource(() => doc.value, fake.host))
    await settle()
    expect(source.value).toEqual({ src: 'odpreview://localhost/id1', srcdoc: undefined })
    expect(fake.docs.get('id1')).toBe('<p>a</p>')

    doc.value = '<p>b</p>'
    await settle()
    expect(source.value.src).toBe('odpreview://localhost/id2')
    expect(fake.dropped).toEqual(['id1'])

    scope.stop()
    expect(fake.dropped).toEqual(['id1', 'id2'])
    expect(fake.docs.size).toBe(0)
  })

  test('a document replaced before it was stored is dropped, never shown', async () => {
    const fake = fakeHost()
    const doc = ref('<p>a</p>')
    fake.hold()
    const { scope, made: source } = inScope(() => usePreviewSource(() => doc.value, fake.host))
    doc.value = '<p>b</p>'
    await nextTick()
    fake.release()
    await settle()
    expect(source.value.src).toBe('odpreview://localhost/id2')
    expect(fake.dropped).toEqual(['id1'])
    expect([...fake.docs.values()]).toEqual(['<p>b</p>'])
    scope.stop()
  })

  test('a refusal that arrives after a newer document was shown changes nothing', async () => {
    let calls = 0
    let failFirst: (error: Error) => void = () => undefined
    const dropped: string[] = []
    const host: PreviewHost = {
      put: () =>
        ++calls === 1
          ? new Promise<string>((_, reject) => {
              failFirst = reject
            })
          : Promise.resolve('id2'),
      drop: async (id) => {
        dropped.push(id)
      },
      url: (id) => `odpreview://localhost/${id}`
    }
    const doc = ref('<p>a</p>')
    const { scope, made: source } = inScope(() => usePreviewSource(() => doc.value, host))
    doc.value = '<p>b</p>'
    await settle()
    expect(source.value.src).toBe('odpreview://localhost/id2')
    failFirst(new Error('refused'))
    await settle()
    expect(source.value).toEqual({ src: 'odpreview://localhost/id2', srcdoc: undefined })
    expect(dropped).toEqual([])
    scope.stop()
  })

  test('a document stored after the frame went away is dropped', async () => {
    const fake = fakeHost()
    const doc = ref('<p>a</p>')
    fake.hold()
    const { scope } = inScope(() => usePreviewSource(() => doc.value, fake.host))
    scope.stop()
    fake.release()
    await settle()
    expect(fake.dropped).toEqual(['id1'])
    expect(fake.docs.size).toBe(0)
  })

  test('an empty document clears the frame and drops what it showed', async () => {
    const fake = fakeHost()
    const doc = ref('<p>a</p>')
    const { scope, made: source } = inScope(() => usePreviewSource(() => doc.value, fake.host))
    await settle()
    doc.value = ''
    await settle()
    expect(source.value).toEqual({ src: undefined, srcdoc: undefined })
    expect(fake.dropped).toEqual(['id1'])
    scope.stop()
  })

  test('falls back to srcdoc when the app refuses the document', async () => {
    const fake = fakeHost({ failPut: true })
    const doc = ref('<p>a</p>')
    const { scope, made: source } = inScope(() => usePreviewSource(() => doc.value, fake.host))
    await settle()
    expect(source.value).toEqual({ src: undefined, srcdoc: '<p>a</p>' })
    scope.stop()
  })

  test('the desktop app serves the same policy the documents carry', () => {
    const rust = readFileSync(repoPath('desktop/src/preview.rs'), 'utf8')
    const served = /pub const PREVIEW_CSP: &str = "([^"]*)";/.exec(rust)?.[1]
    expect(served).toBe(PREVIEW_CSP)
    // The header only adds the sandbox, never loosens the policy.
    expect(rust).toContain('pub const RESPONSE_CSP_EXTRA: &str = "; sandbox allow-scripts";')
  })

  test('the editor may frame the preview origin, and nothing else changes', () => {
    const Conf = v.object({
      app: v.object({ security: v.object({ csp: v.record(v.string(), v.string()) }) })
    })
    const conf = v.parse(
      v.pipe(v.string(), v.parseJson(), Conf),
      readFileSync(repoPath('desktop/tauri.conf.json'), 'utf8')
    )
    const csp = conf.app.security.csp
    expect(csp['frame-src']).toBe(
      "'self' blob: data: odpreview: http://odpreview.localhost https://odpreview.localhost"
    )
    expect(csp['script-src']).toBe("'self' 'unsafe-eval' 'wasm-unsafe-eval'")
  })
})
