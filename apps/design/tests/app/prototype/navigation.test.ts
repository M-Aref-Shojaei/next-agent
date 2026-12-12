import { describe, expect, test } from 'bun:test'

import { resolveFileName } from '@/app/prototype/bundle'
import {
  PLAYER_MESSAGE_SOURCE,
  back,
  canBack,
  canForward,
  createNavigation,
  currentScreen,
  forward,
  restart,
  screenFromMessage,
  visit
} from '@/app/prototype/navigation'

describe('prototype navigation', () => {
  test('visits screens, goes back and forward, and restarts at the entry', () => {
    let nav = createNavigation('index.html')
    expect(currentScreen(nav)).toBe('index.html')
    expect(canBack(nav)).toBe(false)

    nav = visit(nav, 'a.html')
    nav = visit(nav, 'b.html')
    expect(currentScreen(nav)).toBe('b.html')
    nav = back(nav)
    expect(currentScreen(nav)).toBe('a.html')
    expect(canForward(nav)).toBe(true)
    nav = forward(nav)
    expect(currentScreen(nav)).toBe('b.html')
    expect(canForward(nav)).toBe(false)

    nav = restart(nav)
    expect(currentScreen(nav)).toBe('index.html')
    expect(canBack(nav)).toBe(false)
    expect(canForward(nav)).toBe(false)
  })

  test('drops the forward screens when a new one is visited, and ignores the same screen', () => {
    let nav = visit(visit(createNavigation('i'), 'a'), 'b')
    nav = back(back(nav))
    nav = visit(nav, 'c')
    expect(nav.history).toEqual(['i', 'c'])
    expect(visit(nav, 'c')).toBe(nav)
    expect(back(createNavigation('i'))).toEqual(createNavigation('i'))
  })

  test('takes only a known screen from the frame’s message', () => {
    const known = new Set(['index.html', 'a.html'])
    const message = (screen: unknown) => ({
      source: PLAYER_MESSAGE_SOURCE,
      type: 'navigate',
      screen
    })
    expect(screenFromMessage(message('a.html'), known)).toBe('a.html')
    expect(screenFromMessage(message('https://evil.test/'), known)).toBeNull()
    expect(screenFromMessage(message(1), known)).toBeNull()
    expect(screenFromMessage({ type: 'navigate', screen: 'a.html' }, known)).toBeNull()
    expect(screenFromMessage('a.html', known)).toBeNull()
    expect(screenFromMessage(null, known)).toBeNull()
  })

  test('resolves an address a frame’s script asked for against the screen it shows', () => {
    const known = new Set(['index.html', 'sub/a.html', 'b.html'])
    const resolve = (href: string) => resolveFileName('sub/a.html', href, known)
    const message = (href: unknown) => ({ source: PLAYER_MESSAGE_SOURCE, type: 'navigate', href })
    expect(screenFromMessage(message('../b.html?x=1'), known, resolve)).toBe('b.html')
    expect(screenFromMessage(message('/index'), known, resolve)).toBe('index.html')
    expect(screenFromMessage(message('https://evil.test/'), known, resolve)).toBeNull()
    expect(screenFromMessage(message('missing.html'), known, resolve)).toBeNull()
    expect(screenFromMessage(message(1), known, resolve)).toBeNull()
    expect(screenFromMessage(message('b.html'), known)).toBeNull()
  })
})
