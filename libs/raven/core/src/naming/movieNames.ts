import type { DuplicateFile, FileCut } from '@/contract'
import {
  EDITION_PATTERN,
  type NameReading,
  NO_IDS,
  findYear,
  firstTagAt,
  isReleaseTag,
  mergeIds,
  plausibleYear,
  readName,
  stemOf,
  stripTags,
  tidy,
} from '@/naming/nameReading'
import { foldTitle } from '@/naming/titles'

/** A title and year a movie's name reads as. */
export type MovieReading = { title: string; year: number | null }

export type ParsedMovieName = Omit<NameReading, 'withEdition'> & {
  /**
   * Other readings to search when the title finds nothing, best first: the
   * title with the edition it seemed to end in, `Redux Redux`, then the
   * file's own name where its folder named the movie differently,
   * `Dont Make Me (2022)/Don't Make Me Go (2022).mkv`.
   */
  alternatives: MovieReading[]
}

/** The last segment of a relative folder, or '' at a library's root. */
const lastSegment = (folder: string): string =>
  folder.split(/[\\/]/).findLast((segment) => segment !== '') ?? ''

type EditionKeptProps = { name: NameReading; year: number | null }

/** The title with its edition kept, when the name had one, in `year` when it has none of its own. */
const editionKept = ({ name, year }: EditionKeptProps): MovieReading[] =>
  name.withEdition == null ? [] : [{ title: name.withEdition, year: name.year ?? year }]

const readingKey = (reading: MovieReading): string =>
  `${foldTitle(reading.title)}|${reading.year ?? ''}`

type ParseMovieNameProps = {
  fileName: string
  folder: string
}

/**
 * A movie's title, year, edition and ids. Its own folder is read first when
 * that folder's name has a year, the way Radarr names folders; otherwise the
 * file's name is. Ids and editions are taken from either, and the readings
 * not taken are kept as alternatives.
 */
export const parseMovieName = ({ fileName, folder }: ParseMovieNameProps): ParsedMovieName => {
  const fromFile = readName(stemOf(fileName))
  const folderName = lastSegment(folder)
  const fromFolder = folderName ? readName(folderName) : null
  const useFolder = fromFolder?.year != null && fromFolder.title !== ''
  const chosen = useFolder && fromFolder ? fromFolder : fromFile
  const title = chosen.title || tidy(stemOf(fileName)) || fileName
  const year = chosen.year
  // A file with no year of its own is taken to be in its folder's.
  const others = [
    ...editionKept({ name: chosen, year }),
    ...(useFolder
      ? [
          { title: fromFile.title, year: fromFile.year ?? year },
          ...editionKept({ name: fromFile, year }),
        ]
      : []),
  ]
  const alternatives = others.filter((reading, index) => {
    const key = readingKey(reading)
    return (
      foldTitle(reading.title) !== '' &&
      key !== readingKey({ title, year }) &&
      others.findIndex((other) => readingKey(other) === key) === index
    )
  })
  return {
    title,
    year,
    edition: fromFile.edition ?? fromFolder?.edition ?? null,
    ids: mergeIds({ first: fromFile.ids, second: fromFolder?.ids ?? NO_IDS }),
    alternatives,
  }
}

/** Words that say nothing of which cut a file is: articles, and what a cut is called. */
const CUT_FILLER: ReadonlySet<string> = new Set([
  'the',
  'a',
  'an',
  'and',
  'cut',
  'edition',
  'version',
])

const WORD = /[\p{L}\p{N}]+(?:['’]\p{L}+)*/gu

const wordsOf = (text: string): string[] => text.match(WORD) ?? []

/** A word as two namings of it agree: `Director’s` and `directors` alike. */
const foldWord = (word: string): string =>
  word.normalize('NFKD').replace(/\p{M}/gu, '').replace(/['’]/g, '').toLowerCase()

type Regions = { named: string; release: string }

/**
 * A name without its tags, in two: what names the movie, its title and any
 * cut with the year taken out, and the release details after.
 * `Kingdom of Heaven (2005) Directors Cut WEBDL-2160p` names `Kingdom of
 * Heaven Directors Cut` and is released as `WEBDL-2160p`.
 */
const regionsOf = (bare: string): Regions => {
  const found = findYear(bare)
  const before = found ? bare.slice(0, found.at) : ''
  const rest = found ? bare.slice(found.at).replace(/^\(?\d{4}\)?/, '') : bare
  const at = firstTagAt(rest)
  return { named: `${before} ${rest.slice(0, at)}`, release: rest.slice(at) }
}

/**
 * A year left among a name's words, as a scene name puts it before its cut,
 * `The.Matrix.1999.Directors.Cut`, where `findYear` takes no year.
 */
const isYearWord = (word: string): boolean => /^\d{4}$/.test(word) && plausibleYear(Number(word))

/** A cut in these words, or null when they say no more than `Cut` or `Edition`. */
const cutIn = (words: readonly string[]): FileCut | null => {
  const key = words
    .map(foldWord)
    .filter((word) => !CUT_FILLER.has(word))
    .join(' ')
  return key === '' ? null : { label: words.join(' '), key }
}

type ReadCutProps = {
  fileName: string
  titles: readonly (string | null)[]
}

/**
 * Which cut of a movie a file is: Plex's `{edition-...}` when the name has
 * one, else what the name says beyond the movie's `titles`, its year and
 * its release details, so `Alexander 2004 Revisited the Final Cut (2004)`
 * is `Revisited the Final Cut`. Null for a name that says nothing more,
 * which is the cut most files are. Pass TMDB's own titles, not an edited
 * one; a missing original title is null.
 */
export const readCut = ({ fileName, titles }: ReadCutProps): FileCut | null => {
  const stem = stemOf(fileName)
  const tagged = EDITION_PATTERN.exec(stem)?.[1]
  if (tagged != null) return cutIn(wordsOf(tagged))
  const known = new Set(titles.flatMap((title) => wordsOf(title ?? '').map(foldWord)))
  return cutIn(
    wordsOf(regionsOf(stripTags(stem)).named).filter(
      (word) => !known.has(foldWord(word)) && !isYearWord(word) && !isReleaseTag(word),
    ),
  )
}

/**
 * Whether Smart split apart can tell these files apart: whether they read as
 * more than one cut, the cut most files are counting as one. Cuts compare by
 * key, as `Director's Cut` and `Directors Edition` are one cut.
 */
export const canSplitByCut = (files: readonly Pick<DuplicateFile, 'cut'>[]): boolean =>
  new Set(files.map((file) => file.cut?.key ?? '')).size > 1

/** A name's release details, `WEBDL-2160p` or `2160p HEVC`, or null when it gives none. */
export const readRelease = (fileName: string): string | null => {
  const { release } = regionsOf(stripTags(stemOf(fileName)))
  const details = tidy(release.replace(/[[\]]/g, ' '))
  return details === '' ? null : details
}

/** Plex's folders for extras, which belong to a movie or show but are not it. */
const EXTRAS_FOLDERS: ReadonlySet<string> = new Set([
  'behind the scenes',
  'deleted scenes',
  'featurettes',
  'interviews',
  'scenes',
  'shorts',
  'trailers',
  'extras',
  'other',
])

const EXTRAS_SUFFIX = /-(trailer|featurette|behindthescenes|deleted|interview|scene|short|other)$/i

type IsExtraProps = { fileName: string; folder: string }

/** A trailer, featurette or other extra, by Plex's folder names and suffixes: never matched. */
export const isExtra = ({ fileName, folder }: IsExtraProps): boolean =>
  folder.split(/[\\/]/).some((segment) => EXTRAS_FOLDERS.has(segment.trim().toLowerCase())) ||
  EXTRAS_SUFFIX.test(stemOf(fileName))
