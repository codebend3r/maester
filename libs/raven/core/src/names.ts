// The longest name a person may give a server, in code points.
export const NAME_MAX = 80

/**
 * Control and format characters: a bidi control can reorder what is shown around it, and a
 * zero width space hides between letters. The joiners (ZWNJ, ZWJ) and the tag characters
 * stay: Persian spelling and emoji sequences, subdivision flags among them, need them, and
 * none of them can reorder text.
 */
const HIDDEN = /(?!\u200c|\u200d|[\u{E0020}-\u{E007F}])[\p{Cc}\p{Cf}]/u
const HIDDEN_ALL = /(?!\u200c|\u200d|[\u{E0020}-\u{E007F}])[\p{Cc}\p{Cf}]/gu
const WHITESPACE = /\s+/gu

// Text from outside tidied for showing: whitespace collapsed, hidden characters dropped, trimmed.
const tidy = (text: string): string =>
  text.replace(WHITESPACE, ' ').replace(HIDDEN_ALL, '').replace(WHITESPACE, ' ').trim()

type TidyTextProps = { text: string; max: number }

// `text` tidied and cut to `max` code points, so a cut never splits a surrogate pair.
export const tidyText = ({ text, max }: TidyTextProps): string =>
  Array.from(tidy(text)).slice(0, max).join('').trim()

/**
 * A name a person typed, tidied; null when it is empty, past `NAME_MAX` code points (as
 * `tidyText` cuts) or holds a control or format character other than a joiner or a tag.
 */
export const cleanName = (name: string): string | null => {
  const cleaned = name.replace(WHITESPACE, ' ').trim()
  if (cleaned === '' || Array.from(cleaned).length > NAME_MAX) return null
  if (HIDDEN.test(cleaned)) return null
  return cleaned
}

/**
 * How a rename of a server ended: done, refused because the name would not do, or with no
 * account to keep it (accounts off, no one signed in, or a server the account cannot name).
 */
export const RENAME_OUTCOMES = {
  renamed: 'renamed',
  badName: 'badName',
  noAccount: 'noAccount',
} as const

export type RenameOutcome = (typeof RENAME_OUTCOMES)[keyof typeof RENAME_OUTCOMES]
