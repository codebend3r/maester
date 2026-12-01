const LEADING_ARTICLE = /^(the|a|an)\s+/i

const NUMBER_WORDS: Record<string, string> = {
  one: '1',
  two: '2',
  three: '3',
  four: '4',
  five: '5',
  six: '6',
  seven: '7',
  eight: '8',
  nine: '9',
  ten: '10',
  eleven: '11',
  twelve: '12',
}

/**
 * A title folded for comparison: no case, accents or punctuation, `&` as
 * "and", a number spelt out as its digits, and no leading "The", "A" or
 * "An", so "The Lord of the Rings: The Return of the King" and "lord of the
 * rings the return of the king" agree, as do "Fantastic Four" and
 * "Fantastic 4". An apostrophe goes without a trace, so "The King's Man" is
 * "The Kings Man".
 */
export const foldTitle = (title: string): string =>
  title
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’‘`]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(LEADING_ARTICLE, '')
    .split(' ')
    .map((word) => NUMBER_WORDS[word] ?? word)
    .join(' ')
    .trim()

/** Quotes, brackets and other marks before a title's first letter or digit. */
const LEADING_PUNCTUATION = /^[^\p{L}\p{N}]+/u

/**
 * A title as it sorts: without the quotes or punctuation it opens with, nor
 * a leading "The", "A" or "An", so “Wuthering Heights” sits under W and
 * "(500) Days of Summer" under 5.
 */
export const sortTitle = (title: string): string =>
  title.trim().replace(LEADING_PUNCTUATION, '').replace(LEADING_ARTICLE, '')
