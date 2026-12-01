import {
  type NameIds,
  firstTagAt,
  mergeIds,
  readIds,
  readName,
  stemOf,
  stripTags,
  tidy,
} from '@/naming/nameReading'

export type ParsedEpisodeName = {
  show: string
  /** The show with the edition words cut off, "Dragon Ball Z" for "Dragon Ball Z (Uncut)", when `show` has some: a fallback to search on. */
  showWithoutEdition: string | null
  /** The show as the file itself names it, when that differs from the folder: a misspelt folder, `Muderbot/Murderbot - S01E01.mkv`. */
  showFromFile: string | null
  /**
   * The country Sonarr's suffix names, as TMDB writes it (ISO 3166-1, so
   * "The Office (UK)" is GB): what tells two shows of one name apart.
   */
  country: string | null
  /** The show's year, from its folder or the name: "Severance (2022)". */
  year: number | null
  season: number | null
  /** One number, or two for a file holding two episodes; none when the name has no code. */
  episodes: number[]
  /** The episode's own title when the name carries one: "Half Loop". */
  title: string | null
  ids: NameIds
  /** An anime absolute number, `(0123)`, read but not matched on yet. */
  absolute: number | null
  /** An air date in the name, `2026.10.09`, read but not matched on yet. */
  airDate: string | null
}

/** The number a season folder names: `Season 1`, `Season 01`, or 0 for `Specials`; null for any other folder. */
export const seasonFolderNumber = (name: string): number | null => {
  const trimmed = name.trim()
  if (/^specials$/i.test(trimmed)) return 0
  const match = /^(?:season|series|staffel|saison)\s*(\d{1,3})$/i.exec(trimmed)
  return match ? Number(match[1]) : null
}

/** Sonarr's country suffix telling two shows of a name apart: `Euphoria (US)`, `The Office (UK)`. */
const COUNTRY_SUFFIX =
  /\((US|UK|AU|CA|NZ|IE|JP|KR|FR|DE|IT|ES|BR|MX|IN|CN|SE|NO|DK|NL|BE|PL|RU|TR|ZA)\)$/i

/** Sonarr's country codes that TMDB, keeping to ISO 3166-1, writes another way. */
const TMDB_COUNTRIES: Readonly<Record<string, string>> = { UK: 'GB' }

type TitledCountry = { title: string; country: string | null }

/**
 * A name without Sonarr's country suffix, and the country it gives as TMDB
 * writes it: `The Office (UK)` is `The Office` from GB. A name without one
 * gives no country.
 */
export const splitCountry = (name: string): TitledCountry => {
  const code = COUNTRY_SUFFIX.exec(name)?.[1]?.toUpperCase() ?? null
  return {
    title: code === null ? name : name.replace(COUNTRY_SUFFIX, '').trimEnd(),
    country: code == null ? null : (TMDB_COUNTRIES[code] ?? code),
  }
}

/** `S01E02`, `S1E2`, `S01E123`, `S01E01-E02`, `S01E01E02`, and `1x02`. */
const EPISODE_CODE =
  /(?<![A-Za-z0-9])(?:S(\d{1,2})[ ._-]?E(\d{1,3})(?:(?:[ ._-]?E|-E?|E)(\d{1,3}))?|(?<!\d)(\d{1,2})x(\d{2,3}))(?![A-Za-z0-9])/i

const ABSOLUTE = /\((\d{3,4})\)/
const AIR_DATE = /(?<!\d)((?:19|20)\d{2})[.-](\d{2})[.-](\d{2})(?!\d)/

type EpisodeRunProps = { first: number; second: number | null }

/** One episode number, or the run from `first` to `second` when they read as a range. */
const episodeRun = ({ first, second }: EpisodeRunProps): number[] => {
  if (second == null) return [first]
  if (second > first && second - first < 50) {
    return Array.from({ length: second - first + 1 }, (_, index) => first + index)
  }
  return second === first ? [first] : [first, second]
}

type ParseEpisodeNameProps = {
  fileName: string
  folder: string
  fallbackShow?: string
}

/**
 * What an episode's name says: the show (its folder first, then the file
 * name, then `fallbackShow`, the library folder's own name), the season
 * and episode numbers, and the episode's title when there is one.
 */
export const parseEpisodeName = ({
  fileName,
  folder,
  fallbackShow = '',
}: ParseEpisodeNameProps): ParsedEpisodeName => {
  const stem = stripTags(stemOf(fileName))
  const ids = mergeIds({ first: readIds(fileName), second: readIds(folder) })
  const segments = folder.split(/[\\/]/).filter((segment) => segment !== '')
  const showFolder = segments[0] ?? ''
  const seasonFolder = segments.map(seasonFolderNumber).findLast((number) => number != null) ?? null

  const code = EPISODE_CODE.exec(stem)
  const before = code ? stem.slice(0, code.index) : stem
  const after = code ? stem.slice(code.index + code[0].length) : ''
  const absolute = ABSOLUTE.exec(before)
  const airDate = AIR_DATE.exec(stem)

  const fromFile = readName(before.replace(ABSOLUTE, ' ').replace(AIR_DATE, ' '))
  const fromFolder =
    showFolder !== '' && seasonFolderNumber(showFolder) == null ? readName(showFolder) : null
  /*
   * Shows have no editions, so a name ending in a word an edition would,
   * "Australia Remastered", is read whole.
   */
  const fileNamed = fromFile.withEdition ?? fromFile.title
  const named = (fromFolder?.withEdition ?? fromFolder?.title) || fileNamed || fallbackShow
  // The suffix is not searched on, but kept to choose between two shows of the name.
  const showSplit = splitCountry(named)
  const fileSplit = splitCountry(fileNamed)
  const show = showSplit.title
  const plain = splitCountry(fromFolder?.title || fromFile.title || fallbackShow).title
  const fileShow = fileSplit.title
  const showFromFile = fileShow !== '' && fileShow !== show ? fileShow : null

  const season = code ? Number(code[1] ?? code[4]) : seasonFolder
  const secondEpisode = code?.[3]
  const second = secondEpisode == null ? null : Number(secondEpisode)
  const episodes = code ? episodeRun({ first: Number(code[2] ?? code[5]), second }) : []
  const title = code ? tidy(after.slice(0, firstTagAt(after))) || null : null

  return {
    show,
    showWithoutEdition: plain !== '' && plain !== show ? plain : null,
    showFromFile,
    country: showSplit.country ?? fileSplit.country,
    year: fromFolder?.year ?? fromFile.year,
    season,
    episodes,
    title,
    ids,
    absolute: absolute ? Number(absolute[1]) : null,
    airDate: airDate ? `${airDate[1]}-${airDate[2]}-${airDate[3]}` : null,
  }
}
