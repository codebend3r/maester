/*
 * What one file or folder name says, read the way Radarr, Sonarr, Plex and
 * scene releases write names: its title, year, edition, ids and where its
 * release details start. Pure string work, shared by the movie and episode
 * readers so the server's matcher and any client agree on what a name means.
 */

/** Ids a name carries: Plex's `{tmdb-603}` or Jellyfin's and Radarr's `[tmdbid-603]`. */
export type NameIds = {
  tmdb: string | null
  imdb: string | null
  tvdb: string | null
}

/** One name read: a movie's, or the part of an episode's before its code. */
export type NameReading = {
  title: string
  year: number | null
  /** Plex's `{edition-Director's Cut}`, or an edition named bare in the title: `Avatar Theatrical Cut`, `Spy (Extended)`. */
  edition: string | null
  ids: NameIds
  /** The title with the edition it seemed to end in kept, when it had one. */
  withEdition: string | null
}

export const NO_IDS: NameIds = { tmdb: null, imdb: null, tvdb: null }

const ID_PATTERN = /\{(tmdb|imdb|tvdb)-([^{}\s]+)\}|\[(tmdb|imdb|tvdb)id[-=]([^[\]\s]+)\]/gi

export const EDITION_PATTERN = /\{edition-([^{}]+)\}/i

/**
 * An edition named in the title itself, as Radarr's `{Edition Tags}` or a
 * hand-named file puts it, at the end, in brackets or bare: `(Extended Cut)`,
 * `Directors Cut`, `(Unrated)`, `20th Anniversary Edition`.
 */
const EDITION_WORDS =
  "director'?s|extended|theatrical|final|ultimate|unrated|uncut|special|collector'?s|anniversary|remastered|definitive|redux|imax|\\d+(?:st|[nr]d|th) anniversary"
const BARE_EDITION = new RegExp(
  `^(.*?)[\\s(\\[]+((?:${EDITION_WORDS})(?: (?:cut|edition|version))?|(?:cut|edition|version))[)\\]]*$`,
  'i',
)

type TitledEdition = { title: string; edition: string | null }

/** The edition a title names at its end, and the title without it. */
const readBareEdition = (title: string): TitledEdition => {
  const found = BARE_EDITION.exec(title)
  const rest = found?.[1]?.trim() ?? ''
  const edition = found?.[2]?.trim() ?? null
  // A lone "Cut" or "Edition" only counts in brackets, as "The Final Cut" is a film.
  const bracketed = found != null && /[([]/.test(title.slice(rest.length))
  if (
    edition == null ||
    rest === '' ||
    /^(the|a|an)$/i.test(rest) ||
    (!bracketed && /^(cut|edition|version)$/i.test(edition))
  ) {
    return { title, edition: null }
  }
  return { title: tidy(rest), edition }
}

/**
 * Words that start the release details in a name: resolutions, sources,
 * codecs and fixes. Matched against each word of a scene name, and against
 * each half of Radarr's `Bluray-1080p`.
 */
const RELEASE_TAG =
  /^(2160p|1080p|720p|480p|576p|4k|blu-?ray|remux|web-?dl|webrip|web|hdtv|dvdrip|bdrip|brrip|x26[45]|h26[45]|hevc|av1|hdr|hdr10|dv|uhd|proper|repack)$/i

export const isReleaseTag = (word: string): boolean =>
  word.startsWith('[') || word.split('-').some((part) => RELEASE_TAG.test(part))

export const plausibleYear = (year: number): boolean => year >= 1880 && year <= 2100

/** The ids in `name`, the earlier of two of a kind winning. */
export const readIds = (name: string): NameIds => {
  const found = [...name.matchAll(ID_PATTERN)].map((match) => ({
    kind: (match[1] ?? match[3] ?? '').toLowerCase(),
    value: match[2] ?? match[4] ?? '',
  }))
  const first = (kind: keyof NameIds): string | null =>
    found.find((id) => id.kind === kind)?.value ?? null
  return { tmdb: first('tmdb'), imdb: first('imdb'), tvdb: first('tvdb') }
}

type MergeIdsProps = { first: NameIds; second: NameIds }

export const mergeIds = ({ first, second }: MergeIdsProps): NameIds => ({
  tmdb: first.tmdb ?? second.tmdb,
  imdb: first.imdb ?? second.imdb,
  tvdb: first.tvdb ?? second.tvdb,
})

export const stripTags = (name: string): string =>
  name.replace(ID_PATTERN, ' ').replace(new RegExp(EDITION_PATTERN.source, 'gi'), ' ')

export const stemOf = (fileName: string): string => {
  const dot = fileName.lastIndexOf('.')
  return dot > 0 && fileName.length - dot <= 5 ? fileName.slice(0, dot) : fileName
}

/** Scene names separate words with dots or underscores; a name with spaces keeps its own. */
const spaced = (text: string): string =>
  (text.includes(' ') ? text : text.replace(/[._]+/g, ' ')).replace(/\s+/g, ' ')

/** Separators and openers left dangling where the name was cut. */
export const tidy = (text: string): string =>
  spaced(text)
    .replace(/^[\s\-_.([]+/, '')
    .replace(/(?<![\s\-_.([])[\s\-_.([]+$/, '')
    .trim()

type FoundYear = { year: number; at: number }

/** Where the year sits: the last `(YYYY)`, else the last bare year that release tags follow. */
export const findYear = (name: string): FoundYear | null => {
  const bracketed = [...name.matchAll(/\((\d{4})\)/g)].findLast((match) =>
    plausibleYear(Number(match[1])),
  )
  if (bracketed?.index != null) return { year: Number(bracketed[1]), at: bracketed.index }

  const bare = [...name.matchAll(/(?<=^|[\s._\-[(])((?:19|20)\d{2})(?=$|[\s._\-\])])/g)].findLast(
    (match) => {
      const at = match.index ?? 0
      if (at === 0) return false
      const rest = name.slice(at + 4).replace(/^[\s._\-\])]+/, '')
      const next = rest.split(/[\s._]+/)[0] ?? ''
      return rest === '' || isReleaseTag(next)
    },
  )
  return bare?.index != null ? { year: Number(bare[1]), at: bare.index } : null
}

/** Where the release details start in a name without a year, or its length. */
export const firstTagAt = (name: string): number => {
  const found = [...name.matchAll(/[^\s._]+/g)].find((word) => isReleaseTag(word[0]))
  return found?.index ?? name.length
}

/** A title sorted by hand, "Whale, The", with its article back in front: "The Whale". */
const unsortTitle = (title: string): string => {
  const sorted = /^(.+?),\s+(the|a|an)$/i.exec(title)
  return sorted ? `${sorted[2]} ${sorted[1]}` : title
}

/** A DVD region code left in a title: `Alien Resurrection R2`. */
const REGION_TAG = /(?<!\s)\s+R[1-6]$/i

type BeforeOwnYearProps = { title: string; year: number | null }

/**
 * A title that repeats its own year ends there: `Alexander 2004 Revisited
 * the Final Cut (2004)` is `Alexander`. A year that is the title, `2012`,
 * one that ends it, `Death to 2020`, or a different number, `Blade Runner
 * 2049`, stays.
 */
const beforeOwnYear = ({ title, year }: BeforeOwnYearProps): string => {
  if (year == null) return title
  const at = title.search(new RegExp(`(?<=\\s)${year}(?=\\s)`))
  return at > 0 ? tidy(title.slice(0, at)) : title
}

/** Reads one name, a folder's or a file's stem: title, year, edition and ids. */
export const readName = (name: string): NameReading => {
  const ids = readIds(name)
  const edition = EDITION_PATTERN.exec(name)?.[1]?.trim() ?? null
  const bare = stripTags(name)
  const found = findYear(bare)
  const year = found?.year ?? null
  const whole = tidy(bare.slice(0, found ? found.at : firstTagAt(bare)))
  const named = readBareEdition(whole)
  const titled = (text: string): string =>
    unsortTitle(beforeOwnYear({ title: text, year }).replace(REGION_TAG, ''))
  return {
    title: titled(named.title),
    year,
    edition: edition ?? named.edition,
    ids,
    withEdition: named.edition == null ? null : titled(whole),
  }
}

/** The year a folder or file name gives, as the title parser reads it, or null. */
export const yearOf = (name: string): number | null => readName(name).year
