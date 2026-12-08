export const TOKEN_GROUPS = {
  colour: 'colour',
  space: 'space',
  radius: 'radius',
  font: 'font',
  fontSize: 'font-size',
  line: 'line',
  other: 'other',
} as const

export type TokenGroup = (typeof TOKEN_GROUPS)[keyof typeof TOKEN_GROUPS]

// One custom property declared on :root, and the comment written above it.
export type DesignToken = {
  name: string
  value: string
  group: TokenGroup
  note: string | null
}

// Longest prefix first, so `--font-size-` is not read as `--font-`.
const GROUPS: ReadonlyArray<[string, TokenGroup]> = [
  ['--color-', TOKEN_GROUPS.colour],
  ['--space-', TOKEN_GROUPS.space],
  ['--radius-', TOKEN_GROUPS.radius],
  ['--font-size-', TOKEN_GROUPS.fontSize],
  ['--font-', TOKEN_GROUPS.font],
  ['--line-', TOKEN_GROUPS.line],
]

const groupOf = (name: string): TokenGroup =>
  GROUPS.find(([prefix]) => name.startsWith(prefix))?.[1] ?? TOKEN_GROUPS.other

const DECLARATION = /^(--[\w-]+):\s*(.+);$/
const COMMENT = /^\/\/\s?(.*)$/
const BLOCK_COMMENT = /\/\*+([\s\S]*?)\*\//g
const BLOCK_LINE_STAR = /^\*\s?/

// Rewrites each block comment as `//` lines, so both kinds read as one note.
const asLineComments = (scss: string): string =>
  scss.replace(BLOCK_COMMENT, (_block, body: string) =>
    body
      .split('\n')
      .map((line) => line.trim().replace(BLOCK_LINE_STAR, ''))
      .filter((line) => line !== '')
      .map((line) => `// ${line}`)
      .join('\n'),
  )

type CommentAboveProps = { lines: readonly string[]; index: number }

// The run of `//` lines right above `lines[index]`, joined into one note.
const commentAbove = ({ lines, index }: CommentAboveProps): string => {
  const start = lines.findLastIndex((line, at) => at < index && !COMMENT.test(line)) + 1
  return lines
    .slice(start, index)
    .map((line) => COMMENT.exec(line)?.[1] ?? '')
    .join(' ')
    .trim()
}

/**
 * Reads the design tokens out of a stylesheet's `:root` block, in the order
 * they are declared. A comment directly above a token, `//` lines or a
 * block comment, is its note; a blank line in between, or any other
 * declaration, drops it.
 */
export const parseTokens = (scss: string): DesignToken[] => {
  const start = scss.indexOf(':root {')
  if (start === -1) return []
  const end = scss.indexOf('\n}', start)
  const lines = asLineComments(scss.slice(start + ':root {'.length, end === -1 ? undefined : end))
    .split('\n')
    .map((line) => line.trim())
  return lines.flatMap((line, index) => {
    const declaration = DECLARATION.exec(line)
    if (!declaration) return []
    const [, name = '', value = ''] = declaration
    const note = commentAbove({ lines, index })
    return [{ name, value, group: groupOf(name), note: note || null }]
  })
}

const THEME_BLOCK = /^\[data-theme=(['"])([\w-]+)\1\] \{$([\s\S]*?)^\}/gm
const PROPERTY = /^[\t ]*(--[\w-]+):[\t ]*([^\s][^\r\n]*);$/gm

/**
 * Reads each `[data-theme='<id>'] { ... }` block of a stylesheet: the custom
 * properties it declares, by theme id. Only a block whose selector starts its
 * line counts, and only its `--` properties.
 */
export const parseThemes = (scss: string): Record<string, Record<string, string>> =>
  Object.fromEntries(
    [...scss.matchAll(THEME_BLOCK)].map(([, , id = '', body = '']) => [
      id,
      Object.fromEntries(
        [...body.matchAll(PROPERTY)].map(([, name = '', value = '']) => [name, value]),
      ),
    ]),
  )

const HEX = /^#([0-9a-f]{6})$/i

const PERCENT = 100

// A `#rrggbb` colour's red, green and blue, 0 to 255.
const channelsOf = (hex: string): number[] =>
  [0, 2, 4].map((offset) => Number.parseInt(hex.slice(1 + offset, 3 + offset), 16))

// WCAG relative luminance of a `#rrggbb` colour.
const luminance = (hex: string): number => {
  const [red = 0, green = 0, blue = 0] = channelsOf(hex)
    .map((channel) => channel / 255)
    .map((channel) => (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4))
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}

type MixColoursProps = {
  colour: string
  other: string
  // How much of `colour` the mix holds, 0 to 100.
  share: number
}

/**
 * `colour` mixed into `other` by `share` percent, as CSS's `color-mix(in srgb, ...)` and a
 * translucent colour laid over another mix them. Null unless both are `#rrggbb` colours.
 */
export const mixColours = ({ colour, other, share }: MixColoursProps): string | null => {
  if (!HEX.test(colour) || !HEX.test(other)) return null
  const theirs = channelsOf(other)
  return `#${channelsOf(colour)
    .map((channel, place) => (channel * share + (theirs[place] ?? 0) * (PERCENT - share)) / PERCENT)
    .map((channel) => Math.round(channel).toString(16).padStart(2, '0'))
    .join('')}`
}

type ContrastRatioProps = {
  foreground: string
  background: string
}

/**
 * The WCAG contrast ratio between two `#rrggbb` colours, 1 to 21, whichever
 * way round they are. Null for anything else (a colour with alpha depends
 * on what is under it).
 */
export const contrastRatio = ({ foreground, background }: ContrastRatioProps): number | null => {
  if (!HEX.test(foreground) || !HEX.test(background)) return null
  const [lighter = 0, darker = 0] = [luminance(foreground), luminance(background)].toSorted(
    (a, b) => b - a,
  )
  return (lighter + 0.05) / (darker + 0.05)
}
