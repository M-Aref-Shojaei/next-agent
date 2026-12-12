import dedent from 'dedent'
import * as v from 'valibot'

/**
 * What the agent is asked for: one page per direction, each with its own design posture, and a
 * short scoring turn on Open Design's five critique dimensions
 * (`vendor/open-design/design-templates/critique/SKILL.md`).
 */

export const POSTURES = ['minimal', 'bold', 'editorial', 'playful', 'corporate'] as const
export type Posture = (typeof POSTURES)[number]

const POSTURE_BRIEFS: Record<Posture, string> = {
  minimal:
    'Minimal: generous white space, a restrained palette of one accent, quiet typography, nothing decorative that does not inform.',
  bold: 'Bold: oversized display type, strong contrast, saturated colour blocks, confident asymmetric layout.',
  editorial:
    'Editorial: a magazine feel, serif display type over a clear grid, pull quotes, captions, and careful rhythm.',
  playful:
    'Playful: rounded shapes, lively colours, friendly copy, and one unexpected illustrative or layout move.',
  corporate:
    'Corporate: trustworthy and structured, a clear hierarchy, neutral palette with one brand colour, cards and data presented plainly.'
}

/** The postures for `count` directions, in order, each used once. */
export function posturesFor(count: number): Posture[] {
  return POSTURES.slice(0, Math.max(1, Math.min(POSTURES.length, count)))
}

/** The file the page goes to, which the panel reads back. */
export const DIRECTION_FILE = 'index.html'
/** The file the scoring turn writes. */
export const CRITIQUE_FILE = 'critique.json'

export function directionMessage(brief: string, posture: Posture, designMd: string | null): string {
  const system = designMd?.trim()
    ? dedent`
        Use this design system. Follow its colours, typography, spacing, and voice:

        ${designMd.trim()}
      `
    : ''
  return [
    dedent`
      Create one self-contained HTML page named ${DIRECTION_FILE} for this brief:

      ${brief.trim()}

      Design direction: ${POSTURE_BRIEFS[posture]}
    `,
    system,
    dedent`
      Put all CSS in a <style> element in the page. No external scripts, no build step, no other
      files. Build the page now, in this turn, without asking questions first.
    `
  ]
    .filter((part) => part !== '')
    .join('\n\n')
}

export const CRITIQUE_DIMENSIONS = [
  'philosophy',
  'hierarchy',
  'detail',
  'functionality',
  'innovation'
] as const
export type CritiqueDimension = (typeof CRITIQUE_DIMENSIONS)[number]

export function critiqueMessage(): string {
  return dedent`
    Review ${DIRECTION_FILE} in this project as a design critic. Score it from 0 to 10 on five
    dimensions: philosophy (one clear direction held through every detail), hierarchy (what to
    read first, second, third), detail (alignment, spacing, type polish), functionality (does it
    work for its use, readable, usable), innovation (one memorable move beyond the median).

    Write only a file named ${CRITIQUE_FILE} containing a JSON object with exactly these numeric
    keys: {"philosophy": n, "hierarchy": n, "detail": n, "functionality": n, "innovation": n}.
    Do not change ${DIRECTION_FILE} or any other file.
  `
}

const scoreSchema = v.pipe(v.number(), v.minValue(0), v.maxValue(10))
const critiqueSchema = v.object({
  philosophy: scoreSchema,
  hierarchy: scoreSchema,
  detail: scoreSchema,
  functionality: scoreSchema,
  innovation: scoreSchema
})
export type CritiqueScores = v.InferOutput<typeof critiqueSchema>

/** The scores in an agent's answer, which may wrap the JSON object in prose or a code fence. */
export function parseCritique(text: string): CritiqueScores | null {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start === -1 || end <= start) return null
  const parsed = v.safeParse(
    v.pipe(v.string(), v.parseJson(), critiqueSchema),
    text.slice(start, end + 1)
  )
  return parsed.success ? parsed.output : null
}
