import {
  type ApiClient,
  CARD_DESTINATIONS,
  type FactPart,
  ITEM_IMAGE_KINDS,
  ITEM_TYPES,
  type ItemSummary,
  type LibraryIconName,
  type LibraryKind,
  type MediaItem,
  type MediaSort,
  type RatingSource,
  type ShowEntry,
  type Track,
  WATCHED_STATES,
  cardDestination,
  cardTitle,
  codecLabel,
  formatRuntime,
  matchTypeFor,
  mediaEntryKey,
  mediaLabel,
  pickScore,
  progressOf,
  rangeLabel,
  resolutionLabel,
  showEntryKey,
  showCountFacts,
  showSortFact,
  showYears,
  sortFact,
  watchedStateOf,
  type Rating,
} from '@raven/core'

import { LIBRARY_GRID_COPY } from '@/queries/copy'
import type { EpisodeWords } from '@/queries/episodeMark'
import { type SortBadge, sortBadgeSaidOf } from '@/queries/sortBadge'
import { type UpcomingFacts, upcomingSaidOf } from '@/queries/upcomingFacts'
import { ROUTE_TARGETS, type RouteTarget, itemTargetIn } from '@/routes'

// How a card is drawn: a poster stood upright, or a wide frame.
export const CARD_SHAPES = { poster: 'poster', wide: 'wide', square: 'square' } as const

export type CardShape = (typeof CARD_SHAPES)[keyof typeof CARD_SHAPES]

// A picture as React Native's `Image` takes it, with the server's cookies where it needs them.
export type Picture = { uri: string; headers: Record<string, string> }

/**
 * What a card stands for, for the marks a held select offers on a TV: a show or a season by its
 * item, a movie or an episode by the video it plays, an album by its id, and the track playing,
 * whose cover a long press holds. A card with none (a saga, an artist, a playlist, a library)
 * offers no menu.
 */
export const CARD_SUBJECTS = {
  item: 'item',
  video: 'video',
  album: 'album',
  track: 'track',
} as const

export type CardSubject =
  | { kind: typeof CARD_SUBJECTS.item; itemId: number }
  | { kind: typeof CARD_SUBJECTS.video; mediaId: number }
  | {
      kind: typeof CARD_SUBJECTS.album
      albumId: number
      // Whether it is held on the album's own page, where its menu leaves Go to album out.
      isOnAlbum: boolean
    }
  | { kind: typeof CARD_SUBJECTS.track; track: Track }

/**
 * The check a card's picture may wear in its corner: all of it watched, in the theme's primary
 * tone, or requested (or held by its downloader already), in green.
 */
export const CARD_CHECKS = { watched: 'watched', requested: 'requested' } as const

export type CardCheck = (typeof CARD_CHECKS)[keyof typeof CARD_CHECKS]

// A studio as its logo draws it: the logo and its width over its height, null for one shown by its name, and its own colour.
export type StudioFace = {
  name: string
  tint: string | null
  logo: { picture: Picture; aspect: number } | null
}

// One card, on a shelf or in a grid, as both layouts draw it.
export type ShelfCard = {
  key: string
  title: string
  line: string | null
  shape: CardShape
  picture: Picture | null
  // A person's photo, drawn round, their initials standing in for it; left out on any other card.
  isRound?: boolean
  // How far in playback stopped, from 0 to 1.
  progress: number
  // The show's or film's title art, drawn over the picture where a card wears it.
  logo?: Picture | null
  // An episode's own name and place, set under the picture in place of `line`.
  episode?: EpisodeWords | null
  // What a panel says under `line`, the web's wide show card's facts: "1 season · 6 episodes".
  facts?: string | null
  // The picture's chips drawn under `line`: an episode's `DV5`.
  chips?: readonly FactPart[]
  // A movie's scores, in a small ratings panel under a row's words: a saga's movies.
  ratings?: readonly Rating[]
  /**
   * What an iPad's list and tiles say under the title: when it came out, and its picture's
   * quality and codec, those it has. Only a library's cards carry them.
   */
  rowFacts?: readonly string[]
  // The score an iPad's list and tiles draw as a badge after those facts, by the library's chosen source; null for none.
  rowScore?: Rating | null
  // The value the library is sorted by, worn on the picture: any of them on a TV's cards, the score alone under the thumb and in a row; null for none. Only a library's cards carry it.
  sortBadge?: SortBadge | null
  // What a poster on Requests says under its name in place of `line`: its day, its scores and its request.
  upcoming?: UpcomingFacts
  // Set on a card that resumes a video: it is drawn as a resume card, with what is left to watch.
  resume?: { timeLeft: string | null } | null
  // A library's icon, drawn before a row's words, as the side menu's row wears it.
  icon?: LibraryIconName | null
  // A studio's logo and colour, for a tile of the studios; left out on any other card.
  studio?: StudioFace
  // What a held select's menu on a TV, or a long press under the thumb, acts on: the card's item, video or album; null offers no menu.
  subject: CardSubject | null
  // The check in its picture's corner: all of it watched (a video, or every episode of a season or show), or requested; null for none.
  check: CardCheck | null
  // Where pressing it goes: its item's page, or the player for a file with no page.
  target: RouteTarget
}

// The words the checks on a card's picture stand for, said with the card's name.
const CHECK_WORDS = {
  [CARD_CHECKS.watched]: 'Watched',
  [CARD_CHECKS.requested]: 'Requested',
} as const satisfies Record<CardCheck, string>

// The watched check for something all of whose parts are watched; none otherwise.
export const watchedCheckOf = (isWatched: boolean): CardCheck | null =>
  isWatched ? CARD_CHECKS.watched : null

type CardLabelOfProps = {
  card: Pick<ShelfCard, 'title' | 'line' | 'isRound' | 'episode' | 'check' | 'upcoming'>
  // The sort badge the card is drawn with; left out, it wears none.
  badge?: SortBadge | null
}

// What a screen reader says of a card: its title, for a person what they do, for an episode its place and name, the check it wears, the value it is sorted by where it wears that, and all a poster on Requests says under its name.
export const cardLabelOf = ({ card, badge = null }: CardLabelOfProps): string =>
  [
    card.title,
    card.isRound ? card.line : null,
    card.episode?.mark ?? null,
    card.episode?.name ?? null,
    card.check === null ? null : CHECK_WORDS[card.check],
    badge === null ? null : sortBadgeSaidOf(badge),
    ...(card.upcoming ? upcomingSaidOf(card.upcoming) : []),
  ]
    .filter((part): part is string => part !== null)
    .join(', ')

type IsAllWatchedProps = { watched: number; total: number }

// Whether every one of `total` is among the `watched`: a show's or season's episodes.
export const isAllWatched = ({ watched, total }: IsAllWatchedProps): boolean =>
  watchedStateOf({ watched, total }) === WATCHED_STATES.watched

// Where a card's picture comes from and what goes with the request for it.
export type Pictures = {
  api: Pick<
    ApiClient,
    | 'itemImageUrl'
    | 'thumbnailUrl'
    | 'photoUrl'
    | 'albumCoverUrl'
    | 'tmdbPosterSources'
    | 'tmdbBackdropSources'
    | 'studioLogoUrl'
    | 'videoFrameUrl'
  >
  headersFor: (uri: string) => Record<string, string>
}

/**
 * The order a grid's cards are listed in, so each says the value it is in order by, and
 * when it is, for the sorts by when files came; null on a shelf, which has no order to explain.
 */
type Order = { sort: MediaSort; now: Date } | null

type PictureAtProps = Pick<Pictures, 'headersFor'> & { uri: string | null }

export const pictureAt = ({ uri, headersFor }: PictureAtProps) =>
  uri === null ? null : { uri, headers: headersFor(uri) }

type ImageOfProps = Pick<Pictures, 'api'> & {
  item: ItemSummary | null
  kind: typeof ITEM_IMAGE_KINDS.poster | typeof ITEM_IMAGE_KINDS.backdrop
}

export const imageOf = ({ api, item, kind }: ImageOfProps): string | null => {
  if (item === null) return null
  const version = kind === ITEM_IMAGE_KINDS.poster ? item.posterVersion : item.backdropVersion
  return api.itemImageUrl({ id: item.id, kind, version })
}

type VideoTargetProps = Parameters<typeof cardDestination>[0]

/**
 * Where a video's card goes, as the web's card links decide: its item's page in the card's
 * library where `hasPages`, naming the file of a card a movie was split onto or that is one file's, else the player.
 */
export const videoTarget = (props: VideoTargetProps): RouteTarget => {
  const destination = cardDestination(props)
  switch (destination.kind) {
    case CARD_DESTINATIONS.page:
      return {
        kind: ROUTE_TARGETS.item,
        itemId: destination.item.id,
        libraryId: destination.libraryId,
        fileId: destination.file,
      }
    case CARD_DESTINATIONS.player:
      return { kind: ROUTE_TARGETS.play, mediaId: destination.media.id, at: 0 }
    default: {
      const unknown: never = destination
      return unknown
    }
  }
}

type VideoCardProps = Pick<Pictures, 'headersFor'> & {
  media: MediaItem
  title: string
  line: string | null
  shape: CardShape
  uri: string | null
  hasPages: boolean
}

/**
 * A card for one video: what it shows is the caller's, the rest comes from the video. A card
 * `hasPages` opens its item's page; any other plays the video, as the web's frame cards do.
 */
export const videoCard = ({
  media,
  title,
  line,
  shape,
  uri,
  hasPages,
  headersFor,
}: VideoCardProps): ShelfCard => ({
  key: mediaEntryKey(media),
  title,
  line,
  shape,
  picture: pictureAt({ uri, headersFor }),
  progress: progressOf(media),
  subject: { kind: CARD_SUBJECTS.video, mediaId: media.id },
  check: watchedCheckOf(media.watched),
  target: videoTarget({ media, hasPages }),
})

const isFact = (fact: string | null): fact is string => fact !== null && fact !== ''

type RowWords = Required<Pick<ShelfCard, 'rowFacts' | 'rowScore'>>

type VideoRowWordsProps = { media: MediaItem; source: RatingSource }

// What a video's row says: its release, its resolution, range and codec, and its score by the library's chosen source.
export const videoRowWords = ({ media, source }: VideoRowWordsProps): RowWords => ({
  rowFacts: [
    cardTitle(media).date,
    resolutionLabel(media),
    rangeLabel(media),
    media.videoCodec === null ? null : codecLabel(media.videoCodec),
  ].filter(isFact),
  rowScore: pickScore({ ratings: media.item?.ratings ?? [], source }),
})

type ShowRowWordsProps = { entry: ShowEntry; source: RatingSource }

// What a show's row says: the years it ran, and its score.
export const showRowWords = ({ entry, source }: ShowRowWordsProps): RowWords => ({
  rowFacts: [showYears({ year: entry.show.year, endedYear: entry.endedYear })].filter(isFact),
  rowScore: pickScore({ ratings: entry.show.ratings, source }),
})

type SortedLineProps = { media: MediaItem; order: Order }

const sortedLine = ({ media, order }: SortedLineProps): string | null =>
  order === null ? null : sortFact({ media, ...order })

// A video's card as its library lists it: the video, and the order its grid is in, if any.
type MediaCardProps = Pictures & { media: MediaItem; order?: Order }

/**
 * A movie as its poster, else its frame grab, as the web's poster card draws it, under its
 * release day or the value its grid is sorted by.
 */
type MovieCardProps = MediaCardProps

export const movieCard = ({ media, api, headersFor, order = null }: MovieCardProps): ShelfCard => {
  const { title, date } = cardTitle(media)
  return videoCard({
    media,
    title,
    line: sortedLine({ media, order }) ?? date,
    shape: CARD_SHAPES.poster,
    uri:
      imageOf({ api, item: media.item, kind: ITEM_IMAGE_KINDS.poster }) ?? api.thumbnailUrl(media),
    hasPages: true,
    headersFor,
  })
}

/**
 * Any other video as its frame grab and its length, as the web's media card draws it; it plays
 * at once, as the web's frame cards in a library with no pages do.
 */
type FrameCardProps = MediaCardProps

export const frameCard = ({ media, api, headersFor, order = null }: FrameCardProps): ShelfCard =>
  videoCard({
    media,
    title: mediaLabel(media),
    line: sortedLine({ media, order }) ?? formatRuntime(media.duration),
    shape: CARD_SHAPES.wide,
    uri: api.thumbnailUrl(media),
    hasPages: false,
    headersFor,
  })

const isMovieKind = (kind: LibraryKind): boolean => matchTypeFor(kind) === ITEM_TYPES.movie

// How a library's videos are drawn: a Movies library's as posters, any other's as frames.
export const videoShapeFor = (kind: LibraryKind): CardShape =>
  isMovieKind(kind) ? CARD_SHAPES.poster : CARD_SHAPES.wide

type LibraryVideoCardProps = MediaCardProps & { kind: LibraryKind }

// A video as its library's type draws it: `movieCard` in a Movies library, else `frameCard`.
export const libraryVideoCard = ({ kind, ...card }: LibraryVideoCardProps): ShelfCard =>
  isMovieKind(kind) ? movieCard(card) : frameCard(card)

type ShowCardProps = Pictures & { entry: ShowEntry; order?: Order }

// A show as its poster, under the years it ran or the value its grid is sorted by.
export const showCard = ({ entry, api, headersFor, order = null }: ShowCardProps): ShelfCard => ({
  key: showEntryKey(entry.show),
  title: entry.show.title,
  line:
    (order === null ? null : showSortFact({ entry, ...order })) ??
    showYears({ year: entry.show.year, endedYear: entry.endedYear }),
  shape: CARD_SHAPES.poster,
  picture: pictureAt({
    uri: imageOf({ api, item: entry.show, kind: ITEM_IMAGE_KINDS.poster }),
    headersFor,
  }),
  progress: 0,
  subject: { kind: CARD_SUBJECTS.item, itemId: entry.show.id },
  check: watchedCheckOf(isAllWatched({ watched: entry.watchedEpisodes, total: entry.episodes })),
  target: itemTargetIn({ itemId: entry.show.id, libraryId: entry.libraryId }),
})

type ShowPanelCardProps = Pictures & { entry: ShowEntry; order: NonNullable<Order> }

/**
 * A show as the web's wide show card draws it in a TV library's grid: its poster beside its
 * title, the value the grid is sorted by, if the order has one, and its seasons and episodes.
 */
export const showPanelCard = ({ entry, order, ...pictures }: ShowPanelCardProps): ShelfCard => ({
  ...showCard({ entry, order, ...pictures }),
  line: showSortFact({ entry, ...order }),
  facts: showCountFacts(entry).join(LIBRARY_GRID_COPY.factsSeparator),
})
