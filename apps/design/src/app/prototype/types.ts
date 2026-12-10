/** What a prototype is made for; a phone gets a frame in the player. */
export const PROTOTYPE_PLATFORMS = ['mobile', 'web'] as const
export type PrototypePlatform = (typeof PROTOTYPE_PLATFORMS)[number]

/** One text file of a prototype, named by its path inside the prototype, with `/` separators. */
export interface PrototypeFile {
  name: string
  content: string
}

/**
 * A clickable prototype as the agent wrote it: several HTML files that link to one another,
 * with the stylesheets and scripts they use. `entry` is the screen the player starts on.
 */
export interface Prototype {
  title: string
  platform: PrototypePlatform
  entry: string
  files: PrototypeFile[]
}
