import * as v from 'valibot'

/** What the frame's navigation script writes in every message it sends to the player. */
export const PLAYER_MESSAGE_SOURCE = 'od-prototype'

/** The player's place in a prototype: the screens visited, and which one shows. */
export interface Navigation {
  history: readonly string[]
  index: number
}

export function createNavigation(entry: string): Navigation {
  return { history: [entry], index: 0 }
}

export function currentScreen(nav: Navigation): string {
  return nav.history[nav.index]
}

export const canBack = (nav: Navigation) => nav.index > 0
export const canForward = (nav: Navigation) => nav.index < nav.history.length - 1

/** Opens `screen`; the screens ahead are dropped, as a browser's are. The same screen stays. */
export function visit(nav: Navigation, screen: string): Navigation {
  if (screen === currentScreen(nav)) return nav
  return { history: [...nav.history.slice(0, nav.index + 1), screen], index: nav.index + 1 }
}

export function back(nav: Navigation): Navigation {
  return canBack(nav) ? { ...nav, index: nav.index - 1 } : nav
}

export function forward(nav: Navigation): Navigation {
  return canForward(nav) ? { ...nav, index: nav.index + 1 } : nav
}

/** Back to the first screen with nothing behind or ahead. */
export function restart(nav: Navigation): Navigation {
  return createNavigation(nav.history[0])
}

const messageSchema = v.object({
  source: v.literal(PLAYER_MESSAGE_SOURCE),
  type: v.literal('navigate'),
  screen: v.optional(v.string()),
  href: v.optional(v.string())
})

/**
 * The screen a frame asked for in a message, or null. A link names its screen; a script gives an
 * address, which `resolve` turns into a screen. Anything but a screen of this prototype is
 * dropped: the frame runs the agent's code, so its message is a request, never a command.
 */
export function screenFromMessage(
  data: unknown,
  known: ReadonlySet<string>,
  resolve?: (href: string) => string | null
): string | null {
  const parsed = v.safeParse(messageSchema, data)
  if (!parsed.success) return null
  const { screen, href } = parsed.output
  const target = screen ?? (href === undefined ? null : (resolve?.(href) ?? null))
  return target !== null && known.has(target) ? target : null
}
