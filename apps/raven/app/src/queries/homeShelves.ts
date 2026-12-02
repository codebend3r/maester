import {
  type AlbumShelf,
  type AlbumSummary,
  DEFAULT_DATE_FORMAT,
  type DateFormat,
  HOME_SHELF_TYPES,
  type Home,
  type HomeShelf,
  ITEM_IMAGE_KINDS,
  type Library,
  MUSIC_SORTS,
  type PosterEntry,
  SHELF_MUSIC_SORTS,
  type ShelfOrder,
  type ShelfOrders,
  shelfOrderOf,
  tileWords,
  withLibraries,
} from '@raven/core'

import {
  CARD_SHAPES,
  type Pictures,
  type ShelfCard,
  imageOf,
  libraryVideoCard,
  pictureAt,
  showCard,
  videoCard,
} from '@/queries/cards'
import { albumCard } from '@/music/musicCards'
import { episodeWordsOf } from '@/queries/episodeMark'
import { type ShowArts, logoOf, showArtOf } from '@/queries/showArt'
import { timeLeftOf } from '@/queries/timeLeft'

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
  cards: ShelfCard[]
  layout: ShelfLayout
  hasMore: boolean
  // The order a library's shelf on Home is in, which its toggle turns; null for a shelf with no toggle.
  order: ShelfOrder | null
}

// No shelf turned yet: every library's shelf in the default order.
const NO_ORDERS: ShelfOrders = {}

export const CONTINUE_WATCHING = 'Continue watching'

// How many of the videos in progress Home shows: three rows of two, the app's own count, where the web shows nine.
export const HOME_CONTINUE_COUNT = 6

const IN_PROGRESS_KEY = 'in-progress'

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

/**
 * What a library's row on Home holds: the server's shelf of shows or videos, or, for a music
 * library, its albums, read apart from the shelves (`GET /api/home/albums`).
 */
export const HOME_ROW_TYPES = { ...HOME_SHELF_TYPES, albums: 'albums' } as const

type AlbumRow = {
  libraryId: number
  type: typeof HOME_ROW_TYPES.albums
  albums: readonly AlbumSummary[]
}

type HomeRow = HomeShelf | AlbumRow

type HomeRowsOfProps = {
  shelves: readonly HomeShelf[]
  // Each pinned music library's albums, which stand in its row in place of its files.
  albumShelves: readonly AlbumShelf[]
}

/**
 * The rows Home draws: each shelf as the server gave it, but a music library's shelf of files,
 * which the clients that draw no albums keep, gives way to its albums where they were read.
 */
export const homeRowsOf = ({ shelves, albumShelves }: HomeRowsOfProps): HomeRow[] =>
  shelves.map((shelf) => {
    const albums = albumShelves.find(({ libraryId }) => libraryId === shelf.libraryId)
    if (shelf.type !== HOME_SHELF_TYPES.media || albums === undefined) return shelf
    return { libraryId: shelf.libraryId, type: HOME_ROW_TYPES.albums, albums: albums.albums }
  })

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

type LibraryShelvesOfProps = Pictures & {
  rows: readonly HomeRow[]
  libraries: readonly Library[]
  // The order each of Home's shelves is turned to, which gives each its toggle; a search's rows have none.
  orders?: ShelfOrders | null
  // How the account writes an album's date; left out, as an account that never chose reads it.
  format?: DateFormat
}

/**
 * A shelf for each library's row, under the library's name, in the server's order: Home's
 * newest arrivals or releases, or what a search found. A row for a library not in the list is
 * left out.
 */
export const libraryShelvesOf = ({
  rows,
  libraries,
  orders = null,
  format = DEFAULT_DATE_FORMAT,
  ...pictures
}: LibraryShelvesOfProps): ShelfView[] =>
  withLibraries({ shelves: rows, libraries }).map(({ shelf: row, library }) => {
    const order = orders === null ? null : shelfOrderOf({ orders, libraryId: library.id })
    return {
      key: `library:${library.id}`,
      title: library.name,
      libraryId: library.id,
      cards: libraryCards({ row, library, order, format, ...pictures }),
      layout: SHELF_LAYOUTS.row,
      hasMore: false,
      order,
    }
  })

type HomeShelvesOfProps = Pictures & {
  home: Home
  libraries: readonly Library[]
  albumShelves: readonly AlbumShelf[]
  // The art of the shows and films in progress, as `useShowArts` reads it.
  arts: ShowArts
  // The order each library's shelf is turned to; the rows are already in it.
  orders?: ShelfOrders
  // How the account writes an album's date; left out, as an account that never chose reads it.
  format?: DateFormat
}

/**
 * Home's shelves as the web lays them out: what is being watched, its newest
 * `HOME_CONTINUE_COUNT` as a grid, then each pinned library's newest arrivals or releases, as
 * `orders` turns each (`libraryShelvesOf`), a music library's as its albums (`homeRowsOf`). An
 * empty Continue watching is left out.
 */
export const homeShelvesOf = ({
  home,
  libraries,
  albumShelves,
  arts,
  orders = NO_ORDERS,
  format,
  ...pictures
}: HomeShelvesOfProps): ShelfView[] => {
  const continuing: ShelfView[] =
    home.inProgress.length === 0
      ? []
      : [
          {
            key: IN_PROGRESS_KEY,
            title: CONTINUE_WATCHING,
            libraryId: null,
            cards: home.inProgress
              .slice(0, HOME_CONTINUE_COUNT)
              .map((entry) => continueCard({ entry, arts, ...pictures })),
            layout: SHELF_LAYOUTS.grid,
            hasMore: home.inProgress.length > HOME_CONTINUE_COUNT,
            order: null,
          },
        ]
  return [
    ...continuing,
    ...libraryShelvesOf({
      rows: homeRowsOf({ shelves: home.shelves, albumShelves }),
      libraries,
      orders,
      format,
      ...pictures,
    }),
  ]
}
