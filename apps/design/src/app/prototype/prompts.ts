import dedent from 'dedent'

import type { PrototypeScreen } from './screens'
import type { PrototypePlatform } from './types'

/**
 * What the agent is asked for: a few screens, each its own HTML file, linked to one another so
 * the player can click through them.
 */

/** The first screen's file, which the player opens first. */
const ENTRY_FILE = 'index.html'
/** The shared stylesheet the pages may link, which the player puts into each page. */
const STYLE_FILE = 'style.css'

/**
 * The Open Design skill each platform's run follows (`skillId` of the runs route). The mobile
 * skill, `mobile-app`, draws its own iPhone around a single screen, which the player already
 * does, so a phone prototype is asked for in the message alone.
 */
export const PROTOTYPE_SKILL: Partial<Record<PrototypePlatform, string>> = {
  web: 'web-prototype'
}

/** How much of a direction's page goes into the request as the look to keep. */
const SEED_HTML_CHARS = 40_000
/** How much of the canvas's screens, all together, goes into the request. */
export const SCREENS_HTML_CHARS = 150_000

const VIEWPORT: Record<PrototypePlatform, string> = {
  mobile: dedent`
    This is a phone app. Lay every screen out for a 390 by 844 CSS pixel viewport, full width,
    with large tap targets. Draw no device frame, status bar, or notch: the player adds the phone.
  `,
  web: dedent`
    This is a website. Lay every screen out for a 1280 by 800 CSS pixel viewport, with a
    navigation bar that links the main screens on every page.
  `
}

export interface PrototypeMessageInput {
  brief: string
  platform: PrototypePlatform
  designMd: string | null
  /** A direction's page whose look every screen keeps. */
  seedHtml: string | null
  /** The canvas's own screens to link, which replace the screens the agent would design. */
  screens?: readonly PrototypeScreen[] | null
}

/** The request for linking the canvas's own screens, as they are, into a prototype. */
function screensMessage(input: PrototypeMessageInput, screens: readonly PrototypeScreen[]): string {
  const share = Math.floor(SCREENS_HTML_CHARS / screens.length)
  const pages = screens.map(
    (screen) =>
      `--- ${screen.file} (the screen "${screen.name}") ---\n${screen.html.slice(0, share)}`
  )
  return [
    dedent`
      Turn these existing screens into a clickable prototype. How they link:

      ${input.brief.trim()}
    `,
    VIEWPORT[input.platform],
    dedent`
      Write one HTML file per screen below, with the file name it is given; ${ENTRY_FILE} is the
      first screen. Keep each screen exactly as it is: the same layout, text, colours, fonts, and
      images. Do not redesign them, add screens, or drop any. Keep every img src and url() path
      unchanged. Only make the elements that should go somewhere into plain relative links,
      <a href="home.html">, by wrapping them or turning them into <a> elements that keep their
      look, and add a small back link only to a screen that has no way back. Do not use
      JavaScript to change the address. Build all the files now, in this turn, without asking
      questions first.
    `,
    ...pages
  ].join('\n\n')
}

export function prototypeMessage(input: PrototypeMessageInput): string {
  if (input.screens?.length) return screensMessage(input, input.screens)
  const system = input.designMd?.trim()
    ? dedent`
        Use this design system. Follow its colours, typography, spacing, and voice:

        ${input.designMd.trim()}
      `
    : ''
  const seed = input.seedHtml?.trim()
    ? [
        'Keep the look of this existing design on every screen: its colours, type, spacing, and layout language.',
        input.seedHtml.trim().slice(0, SEED_HTML_CHARS)
      ].join('\n\n')
    : ''
  return [
    dedent`
      Create a clickable multi-screen prototype for this brief:

      ${input.brief.trim()}
    `,
    VIEWPORT[input.platform],
    dedent`
      The prototype is several HTML files, one per screen, 3 to 6 screens in all. This replaces
      any instruction to write a single file. ${ENTRY_FILE} is the first screen; name the others
      after what they show, such as detail.html or checkout.html. Link the screens with plain
      relative links, <a href="detail.html">, for every button, tab, card, and menu item that
      should go somewhere, and give every screen a way back or home. Do not use JavaScript to
      change the address.
    `,
    system,
    seed,
    dedent`
      Put the CSS every screen shares in ${STYLE_FILE} and link it with
      <link rel="stylesheet" href="${STYLE_FILE}">, or put it in a <style> element on each page. No
      external scripts, fonts, or images, no build step. Build all the screens now, in this turn,
      without asking questions first.
    `
  ]
    .filter((part) => part !== '')
    .join('\n\n')
}
