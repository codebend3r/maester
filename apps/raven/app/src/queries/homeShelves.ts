import {
  DEFAULT_DATE_FORMAT,
  type DateFormat,
  HOME_ROW_TYPES,
  type HomeRow,
  ITEM_IMAGE_KINDS,
  type Library,
  MUSIC_SORTS,
  type PosterEntry,
  SHELF_MUSIC_SORTS,
  type ShelfOrder,
  isMusicLibrary,
  listsShows,
  tileWords,
  withLibraries,
} from '@raven/core'
import { CONTINUE_WATCHING_SHARED_COPY } from '@raven/ui/headless'

import {
  CARD_SHAPES,
  type CardShape,
  type Pictures,
  type ShelfCard,
  imageOf,
  libraryVideoCard,
  pictureAt,
  showCard,
  videoCard,
  videoShapeFor,
} from '@/queries/cards'
import { albumCard } from '@/music/musicCards'
import { episodeWordsOf } from '@/queries/episodeMark'
import { type ShowArts, logoOf, showArtOf } from '@/queries/showArt'
import { timeLeftOf } from '@/queries/timeLeft'
import type { RouteTarget } from '@/routes'

// How a shelf lays its cards out: one row that scrolls sideways, or a grid of wide cards.
export const SHELF_LAYOUTS = { row: 'row', grid: 'grid' } as const

export type ShelfLayout = (typeof SHELF_LAYOUTS)[keyof typeof SHELF_LAYOUTS]

/**
 * A shelf of cards; a library's names the library its title opens, Continue watching none. A
 * grid that `hasMore` than it shows opens the whole list from its title.
 */
export type ShelfView = {
  key: string
  title: string
  libraryId: number | null
  /**
   * The page of its own a shelf's title opens, as a person's titles open the person's, and the
   * words of that way in; left out on a library's shelf and on Continue watching.
   */
  page?: { target: RouteTarget; seeAll: string }
  cards: ShelfCard[]
  layout: ShelfLayout
  hasMore: boolean
  // The order a library's shelf on Home is in, which its toggle turns; null for a shelf with no toggle.
  order: ShelfOrder | null
  /**
   * The shape of the cards a library's shelf on Home waits for while it is read, which the row
   * stands in for at their height; null once its cards are here.
   */
  waitingFor: CardShape | null
}

export const CONTINUE_WATCHING = CONTINUE_WATCHING_SHARED_COPY.title

// How many of the videos in progress Home shows: three rows of two, the app's own count, where the web shows nine.
export const HOME_CONTINUE_COUNT = 6

const IN_PROGRESS_KEY = 'in-progress'

// The videos in progress Home draws, and so the only ones whose art it reads: the newest `HOME_CONTINUE_COUNT`.
export const continueShownOf = (entries: readonly PosterEntry[]): readonly PosterEntry[] =>
  entries.slice(0, HOME_CONTINUE_COUNT)

type ContinueCardProps = Pictures & { entry: PosterEntry; arts: ShowArts }

/**
 * A video in progress, wide, on its show's or film's backdrop with its title art over it:
 * never an episode's own frame grab, which says less than the show's art does, unless the
 * show's backdrop is not read yet or there is none. An episode says its own name and place
 * under the art, a film its year.
 */
export const continueCard = ({ entry, arts, api, headersFor }: ContinueCardProps): ShelfCard => {
  const { media } = entry
  const { item } = media
  const filmBackdrop =
    item === null || item.backdropVersion === null
      ? null
      : pictureAt({ uri: imageOf({ api, item, kind: ITEM_IMAGE_KINDS.backdrop }), headersFor })
  const episode = episodeWordsOf(media)
  const words = tileWords(media)
  const card = videoCard({
    media,
    ...words,
    shape: CARD_SHAPES.wide,
    uri: api.thumbnailUrl(media),
    hasPages: true,
    headersFor,
  })
  return {
    ...card,
    picture: filmBackdrop ?? showArtOf({ entry, arts })?.backdrop ?? card.picture,
    line: episode === null ? words.line : null,
    episode,
    logo: logoOf({ entry, arts }),
    resume: { timeLeft: media.position > 0 ? timeLeftOf(media) : null },
  }
}

// How many cards a library's row holds.
export const homeRowSizeOf = (row: HomeRow): number => {
  switch (row.type) {
    case HOME_ROW_TYPES.albums:
      return row.albums.length
    case HOME_ROW_TYPES.shows:
      return row.shows.length
    case HOME_ROW_TYPES.media:
      return row.media.length
    default: {
      const unknown: never = row
      return unknown
    }
  }
}
type LibraryCardsProps = Pictures & {
  row: HomeRow
  library: Library
  // The order Home turned the row to; null for a row with no order of its own, as a search's.
  order: ShelfOrder | null
  format: DateFormat
}

/**
 * A library's row of cards: a music library's albums, one cover each, in the order
 * the server lists them, as the web's Home draws it; any other library's shelf as its files are.
 */
const libraryCards = ({
  row,
  library,
  order,
  format,
  ...pictures
}: LibraryCardsProps): ShelfCard[] => {
  switch (row.type) {
    case HOME_ROW_TYPES.albums:
      return row.albums.map((album) =>
        albumCard({
          album,
          sort: order === null ? MUSIC_SORTS.release : SHELF_MUSIC_SORTS[order],
          format,
          ...pictures,
        }),
      )
    case HOME_ROW_TYPES.shows:
      return row.shows.map((entry) => showCard({ entry, ...pictures }))
    case HOME_ROW_TYPES.media:
      return row.media.map((media) =>
        libraryVideoCard({ kind: library.settings.kind, media, ...pictures }),
      )
    default: {
      const unknown: never = row
      return unknown
    }
  }
}

// A library's shelf by its id, which its cards' places on the screen name too.
const libraryShelfKeyOf = (libraryId: number): string => `library:${libraryId}`

type LibraryShelfOfProps = Pictures & {
  row: HomeRow
  library: Library
  // The order the row is turned to, which gives the shelf its toggle; a search's row has none.
  order: ShelfOrder | null
  // How the account writes an album's date.
  format: DateFormat
}

// One library's row as a shelf under the library's name.
export const libraryShelfOf = ({
  row,
  library,
  order,
  format,
  ...pictures
}: LibraryShelfOfProps): ShelfView => ({
  key: libraryShelfKeyOf(library.id),
  title: library.name,
  libraryId: library.id,
  cards: libraryCards({ row, library, order, format, ...pictures }),
  layout: SHELF_LAYOUTS.row,
  hasMore: false,
  order,
  waitingFor: null,
})

type LibraryShelvesOfProps = Pictures & {
  rows: readonly HomeRow[]
  libraries: readonly Library[]
  // How the account writes an album's date; left out, as an account that never chose reads it.
  format?: DateFormat
}

/**
 * A shelf for each library's row, under the library's name, in the server's order, as a search
 * found them. A row for a library not in the list is left out.
 */
export const libraryShelvesOf = ({
  rows,
  libraries,
  format = DEFAULT_DATE_FORMAT,
  ...pictures
}: LibraryShelvesOfProps): ShelfView[] =>
  withLibraries({ shelves: rows, libraries }).map(({ shelf: row, library }) =>
    libraryShelfOf({ row, library, order: null, format, ...pictures }),
  )

// The shape a library's cards on Home take: a music library's album covers, shows' and movies' posters, other videos' frames.
const homeCardShapeOf = ({ settings }: Library): CardShape => {
  if (isMusicLibrary({ settings })) return CARD_SHAPES.square
  return listsShows(settings.kind) ? CARD_SHAPES.poster : videoShapeFor(settings.kind)
}

type WaitingShelfOfProps = { library: Library; order: ShelfOrder }

/**
 * A library's shelf on Home while its row is read: its title and toggle, and in place of its
 * cards a row as tall as theirs, so nothing under it moves as they come.
 */
export const waitingShelfOf = ({ library, order }: WaitingShelfOfProps): ShelfView => ({
  key: libraryShelfKeyOf(library.id),
  title: library.name,
  libraryId: library.id,
  cards: [],
  layout: SHELF_LAYOUTS.row,
  hasMore: false,
  order,
  waitingFor: homeCardShapeOf(library),
})

type ContinueShelvesOfProps = Pictures & {
  entries: readonly PosterEntry[]
  // The art of the shows and films in progress, as `useShowArts` reads it.
  arts: ShowArts
}

/**
 * Home's Continue watching as the web lays it out, its newest `HOME_CONTINUE_COUNT` as a grid
 * that says when there are more; none while nothing is in progress.
 */
export const continueShelvesOf = ({
  entries,
  arts,
  ...pictures
}: ContinueShelvesOfProps): ShelfView[] =>
  entries.length === 0
    ? []
    : [
        {
          key: IN_PROGRESS_KEY,
          title: CONTINUE_WATCHING,
          libraryId: null,
          cards: continueShownOf(entries).map((entry) =>
            continueCard({ entry, arts, ...pictures }),
          ),
          layout: SHELF_LAYOUTS.grid,
          hasMore: entries.length > HOME_CONTINUE_COUNT,
          order: null,
          waitingFor: null,
        },
      ]
