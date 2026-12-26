import {
  ITEM_TYPES,
  type ItemSummary,
  type MediaItem,
  RATING_SOURCES,
  type Rating,
  type RatingSource,
} from '@/contract'
import { releaseLabel } from '@/itemFacts'

const pad = (value: number): string => String(value).padStart(2, '0')

type EpisodeCodeProps = {
  season: number | null
  episode: number | null
}

// "S01E02", or "S01" for a season; null when there is no number to show.
export const episodeCode = ({ season, episode }: EpisodeCodeProps): string | null => {
  if (season == null) return null
  return episode == null ? `S${pad(season)}` : `S${pad(season)}E${pad(episode)}`
}

// "S01", a season's mark as the player and an episode's page set it apart from the episode's.
export const seasonTag = (season: number): string => `S${pad(season)}`

// "E02", an episode's mark beside its season's.
export const episodeNumberTag = (episode: number): string => `E${pad(episode)}`

// The words for a season and its place, season 0's among them, which has no number worth padding.
const EPISODE_TAG_COPY = {
  season: (season: number) => `Season ${season}`,
  specials: 'Specials',
  special: (episode: number) => `Special ${episode}`,
} as const

// A season's name: "Season 3", or "Specials" for season 0.
export const seasonLabel = (season: number): string =>
  season === 0 ? EPISODE_TAG_COPY.specials : EPISODE_TAG_COPY.season(season)

/**
 * An episode's place in short, as the player and an episode's page set it apart: "S01 · E02",
 * "S01" for a season, "Special 5" or "Specials" for season 0; null without a season.
 */
export const episodeTag = ({ season, episode }: EpisodeCodeProps): string | null => {
  if (season == null) return null
  if (season === 0)
    return episode == null ? EPISODE_TAG_COPY.specials : EPISODE_TAG_COPY.special(episode)
  return episode == null ? seasonTag(season) : `${seasonTag(season)} · ${episodeNumberTag(episode)}`
}

/**
 * An episode's place as a card says it, on one line and unpadded: "S5.E1", or "S5" for a
 * season; a special reads as `episodeTag` says it. Null without a season.
 */
export const cardMarkOf = ({ season, episode }: EpisodeCodeProps): string | null => {
  if (season === null || season === 0) return episodeTag({ season, episode })
  return episode === null ? `S${season}` : `S${season}.E${episode}`
}

// "The Matrix (1999)", or "Severance · S01E02 · Half Loop" for an episode.
export const itemLabel = (item: ItemSummary): string => {
  if (item.type === ITEM_TYPES.episode || item.type === ITEM_TYPES.season) {
    return [
      item.show?.title ?? null,
      episodeCode(item),
      item.type === ITEM_TYPES.episode ? item.title : null,
    ]
      .filter((part): part is string => part != null && part !== '')
      .join(' · ')
  }
  return item.year == null ? item.title : `${item.title} (${item.year})`
}

/**
 * The name a video goes by outside its library page: the history, the
 * favourites and the player. A matched file takes its item's name; an
 * unmatched one in a Movies library its parsed title and year.
 */
export const mediaLabel = (media: MediaItem): string => {
  if (media.item) return itemLabel(media.item)
  return media.year == null ? media.title : `${media.title} (${media.year})`
}

/**
 * Where an episode falls in its show, as the up next card says it: "Season
 * 2, Episode 4", or "Special 3" for season 0. Null for anything else.
 */
export const episodePlace = (media: MediaItem): string | null => {
  const item = media.item
  if (item?.type !== ITEM_TYPES.episode || item.season == null || item.episode == null) return null
  if (item.season === 0) return `Special ${item.episode}`
  return `Season ${item.season}, Episode ${item.episode}`
}

// The version Play starts: a saved spot wins, so Play resumes where the viewer stopped, in whichever version.
export const primaryVersion = (versions: readonly MediaItem[]): MediaItem | undefined =>
  versions.find((version) => version.position > 0) ?? versions[0]

export type CardTitle = {
  title: string
  // The release day, or the year when that is all that is known; what a card says under the title.
  date: string | null
}

/**
 * The title a card shows, and the release day beneath it. An episode's title
 * alone says little on a poster, so it comes with its show and number, and no
 * date. A movie split onto several cards names each card's cut or release
 * after the title: `Alexander (Revisited the Final Cut)`.
 */
export const cardTitle = (media: MediaItem): CardTitle => {
  if (!media.item) return { title: media.title, date: releaseLabel({ year: media.year }) }
  if (media.item.type === ITEM_TYPES.episode) return { title: itemLabel(media.item), date: null }
  const title = media.variant == null ? media.item.title : `${media.item.title} (${media.variant})`
  return { title, date: releaseLabel(media.item) }
}

type EpisodeLineProps = EpisodeCodeProps & { title: string }

// An episode's code and title, "S01E02 · Half Loop", as its show's name or art heads it; null with neither.
export const episodeLine = ({ season, episode, title }: EpisodeLineProps): string | null => {
  const line = [episodeCode({ season, episode }), title]
    .filter((part): part is string => part != null && part !== '')
    .join(' · ')
  return line === '' ? null : line
}

// What `artItemIdOf` reads of an item: its id, and its show's when it is part of one.
type ArtItem = Pick<ItemSummary, 'id' | 'show'>

/**
 * The item whose art stands for `item`: an episode or season wears its show's, since only a show
 * or a film has title art and a backdrop.
 */
export const artItemIdOf = (item: ArtItem): number => item.show?.id ?? item.id

type TileWords = { title: string; line: string | null }

// What a wide tile names: the show, with the episode under it, else the movie and its release day.
export const tileWords = (media: MediaItem): TileWords => {
  const { item } = media
  if (item && item.type === ITEM_TYPES.episode && item.show) {
    return { title: item.show.title, line: episodeLine(item) }
  }
  const { title, date } = cardTitle(media)
  return { title, line: date }
}

type PickScoreProps = {
  ratings: readonly Rating[]
  source: RatingSource
}

// The score a card shows: the library's chosen source, else TMDB's, else none.
export const pickScore = ({ ratings, source }: PickScoreProps): Rating | null =>
  ratings.find((rating) => rating.source === source) ??
  ratings.find((rating) => rating.source === RATING_SOURCES.tmdb) ??
  null

// Every rating source, in the order a ratings panel and a rating sort's picker list them.
export const RATING_SOURCE_ORDER = [
  RATING_SOURCES.metacritic,
  RATING_SOURCES.letterboxd,
  RATING_SOURCES.imdb,
  RATING_SOURCES.tmdb,
] as const satisfies readonly RatingSource[]

// The scores a title has, in a ratings panel's order; a source with none is left out.
export const inSourceOrder = (ratings: readonly Rating[]): Rating[] =>
  RATING_SOURCE_ORDER.flatMap((source) => ratings.find((each) => each.source === source) ?? [])

const percentFigure = (rating: Rating): string => String(Math.round(rating.value * 10))
const outOfTenFigure = (rating: Rating): string => rating.value.toFixed(1)
// A score out of 10 as Letterboxd writes it, out of 5 stars: "4.1".
const outOfFiveFigure = (rating: Rating): string => (rating.value / 2).toFixed(1)

// A whole point out of 10 as a source writes its ends: "7" to "7.9", "3.5" to "3.9" stars, "70" to "79".
type ScoreSpan = readonly [from: string, to: string]

const outOfHundredSpan = (point: number): ScoreSpan => [`${point * 10}`, `${point * 10 + 9}`]

/**
 * How a source writes a score: its `figure` in a ratings panel, before its
 * scale; its `card` figure and the `unit` after it on a card and along the
 * jump strip; and the `span` of a whole point out of 10 on that strip.
 */
type ScoreWriting = {
  figure: (rating: Rating) => string
  card: (rating: Rating) => string
  unit: string | null
  span: (point: number) => ScoreSpan
}

export const SCORE_WRITING = {
  [RATING_SOURCES.metacritic]: {
    figure: percentFigure,
    card: percentFigure,
    unit: null,
    span: outOfHundredSpan,
  },
  [RATING_SOURCES.letterboxd]: {
    figure: outOfFiveFigure,
    card: outOfFiveFigure,
    unit: null,
    span: (point) => [(point / 2).toFixed(1), (point / 2 + 0.4).toFixed(1)],
  },
  [RATING_SOURCES.imdb]: {
    figure: outOfTenFigure,
    card: outOfTenFigure,
    unit: null,
    span: (point) => [`${point}`, `${point}.9`],
  },
  [RATING_SOURCES.tmdb]: {
    figure: outOfTenFigure,
    card: percentFigure,
    unit: '%',
    span: outOfHundredSpan,
  },
} as const satisfies Record<RatingSource, ScoreWriting>

// A score's number as a ratings panel shows it, before its scale: "72" for "72/100", "6.4" for "6.4/10", "4.1" for "4.1/5".
export const scoreFigure = (rating: Rating): string => SCORE_WRITING[rating.source].figure(rating)

// How a score reads on a card: its card figure, and its source's unit after it, "82%" for TMDB's.
export const formatScore = (rating: Rating): string => {
  const { card, unit } = SCORE_WRITING[rating.source]
  return `${card(rating)}${unit ?? ''}`
}

// How far along its bar a score reaches, from 0 to 100.
export const scoreBarPercent = (rating: Rating): number =>
  Math.min(100, Math.max(0, rating.value * 10))
