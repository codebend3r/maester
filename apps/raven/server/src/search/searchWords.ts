import type Sqlite from 'better-sqlite3'

// The SQL function that folds a column the way `foldForSearch` folds a search.
const SEARCH_FOLD_FUNCTION = 'raven_search_fold'

// The named parameters a search's words are bound as: `@search_word_0`, `@search_word_1` and on.
const WORD_PARAM = 'search_word_'

// Marks an accent leaves behind once a letter is decomposed: the "´" of "é".
const COMBINING_MARKS = /\p{M}/gu

// Apostrophes join a word's parts, so "don't" reads as "dont".
const APOSTROPHES = /['‘’ʼ]/g

// Anything but a letter or a digit separates words: "spider-man" is "spider" and "man".
const SEPARATORS = /[^\p{L}\p{N}]+/gu

/**
 * `text` as search compares it: accents, case and apostrophes gone, and
 * every other run of punctuation or space one space, so "Pokémon: Spider-Man"
 * reads "pokemon spider man".
 */
export const foldForSearch = (text: string): string =>
  text
    .normalize('NFD')
    .replace(COMBINING_MARKS, '')
    .toLowerCase()
    .replace(APOSTROPHES, '')
    .replace(SEPARATORS, ' ')
    .trim()

/**
 * As much of a search as is read: past any title there is, and short of what would have the
 * server compare thousands of words with every title it holds.
 */
const SEARCH_LIMITS = { characters: 300, words: 24 } as const

/**
 * The distinct words of `search`, folded, each of which a match must hold. One too long to be a
 * title is read as far as `SEARCH_LIMITS`.
 */
export const searchWordsOf = (search: string): string[] =>
  [
    ...new Set(
      foldForSearch(search.slice(0, SEARCH_LIMITS.characters))
        .split(' ')
        .filter((word) => word !== ''),
    ),
  ].slice(0, SEARCH_LIMITS.words)

type HoldsWordsProps = { text: string; words: readonly string[] }

// Whether `text`, folded already, holds every word, in any order and as part of a word.
export const holdsWords = ({ text, words }: HoldsWordsProps): boolean =>
  words.every((word) => text.includes(word))

type RegisterSearchFoldProps = { db: Sqlite.Database }

// Teaches a connection the fold a `WordsSearch` reads its columns through; every connection that searches needs it.
export const registerSearchFold = ({ db }: RegisterSearchFoldProps): void => {
  db.function(SEARCH_FOLD_FUNCTION, { deterministic: true }, (text: unknown) =>
    typeof text === 'string' ? foldForSearch(text) : '',
  )
}

// A word's parameter name, `WORD_PARAM` and its place in the search.
type WordParam = `${typeof WORD_PARAM}${number}`

// A search's words bound by name, to spread into a statement's named parameters.
export type SearchWordParams = Partial<Record<WordParam, string>>

/**
 * A search as SQL: `matching` holds when every word of the search is found
 * in one of `fields`, in any order and as part of a word, so "odyssey space"
 * finds "2001: A Space Odyssey"; `params` binds the words. A search with no
 * words is `TRUE`, so a listing with none checks nothing. Fields are SQL
 * expressions; a null one counts as empty.
 */
type WordsSearch = {
  matching: (fields: readonly string[]) => string
  params: SearchWordParams
}

export const wordsSearchOf = (search: string): WordsSearch => {
  const names = searchWordsOf(search).map((word, index): [WordParam, string] => [
    `${WORD_PARAM}${index}`,
    word,
  ])
  return {
    params: Object.fromEntries(names),
    matching: (fields) => {
      if (names.length === 0) return 'TRUE'
      const text = `${SEARCH_FOLD_FUNCTION}(${fields.map((field) => `COALESCE(${field}, '')`).join(` || ' ' || `)})`
      return `(${names.map(([name]) => `instr(${text}, @${name}) > 0`).join(' AND ')})`
    },
  }
}
