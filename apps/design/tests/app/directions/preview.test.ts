import { describe, expect, test } from 'bun:test'

import { PREVIEW_CSP, PREVIEW_SANDBOX, previewDocument } from '@/app/directions/preview'

describe('direction previews', () => {
  test('run scripts in an opaque origin with nothing else allowed', () => {
    const allowed = PREVIEW_SANDBOX.split(/\s+/)
    expect(allowed).toEqual(['allow-scripts'])
  })

  test('reach no network', () => {
    expect(PREVIEW_CSP.startsWith("default-src 'none'")).toBe(true)
    expect(PREVIEW_CSP).not.toMatch(/https?:|\*/)
    expect(PREVIEW_CSP).toContain("connect-src 'none'")
    expect(PREVIEW_CSP).toContain("form-action 'none'")
  })

  test('put the policy first in the head, ahead of anything the page holds', () => {
    const doc = previewDocument(
      '<!DOCTYPE html><html><head><meta http-equiv="Content-Security-Policy" content="default-src *"><link rel="stylesheet" href="https://fonts.example/x.css"></head><body><img src="https://x/a.png"></body></html>'
    )
    const policy = doc.indexOf(PREVIEW_CSP)
    expect(policy).toBeGreaterThan(0)
    expect(policy).toBeLessThan(doc.indexOf('<link'))
    expect(policy).toBeLessThan(doc.indexOf('<img'))
    expect(doc).not.toContain('default-src *')
    expect(doc.toLowerCase().match(/<!doctype/g)).toHaveLength(1)
  })

  test('drop refreshes, base addresses, and prefetches, even with a > in a value', () => {
    const doc = previewDocument(
      '<meta content="0;url=http://127.0.0.1:631/x>" http-equiv="refresh"><base href="http://x/"><link rel="preconnect" href="https://x"><p>kept</p>'
    )
    expect(doc).not.toContain('refresh')
    expect(doc).not.toContain('<base')
    expect(doc).not.toContain('preconnect')
    expect(doc.endsWith('<p>kept</p>')).toBe(true)
  })

  test('do not mistake a header for the head', () => {
    const doc = previewDocument('<header><img src="https://x/"></header>')
    expect(doc.indexOf(PREVIEW_CSP)).toBeLessThan(doc.indexOf('<header'))
    expect(doc.slice(0, doc.indexOf('</head>'))).toContain(PREVIEW_CSP)
  })
})
