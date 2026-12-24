import {
  type MediaItem,
  isItemSummary,
  isMediaItem,
  isMediaList,
  isShowEntry,
} from '@/contract/items'
import { isAlbumList, isAlbumSummary } from '@/contract/music'
import {
  type Infer,
  isBoolean,
  isNumber,
  isString,
  listOf,
  nullable,
  object,
  oneOf,
  optional,
  union,
  literal,
} from '@/schema'

export const HOME_SHELF_TYPES = { shows: 'shows', media: 'media' } as const

/**
 * The two orders a library's shelf on Home comes in: what the library gained last first, or
 * what came out last first (a film's or a show's year, an album's release).
 */
export const SHELF_ORDERS = { added: 'added', released: 'released' } as const

export type ShelfOrder = (typeof SHELF_ORDERS)[keyof typeof SHELF_ORDERS]

export const isShelfOrder = oneOf(Object.values(SHELF_ORDERS))

// The order a shelf comes in when nothing names one.
export const DEFAULT_SHELF_ORDER: ShelfOrder = SHELF_ORDERS.added

// The query parameter `GET /api/home` and `GET /api/home/albums` take a shelf order in: `?order=`.
export const SHELF_ORDER_PARAM = 'order'

/**
 * A library's row on the home page: a library's newest arrivals or newest
 * releases, as `?order=` asks, or what a search found in it, by title. A TV shows library
 * gives its shows; any other library gives its videos.
 */
export const isHomeShelf = union(
  object({
    libraryId: isNumber,
    type: literal(HOME_SHELF_TYPES.shows),
    shows: listOf(isShowEntry),
  }),
  object({ libraryId: isNumber, type: literal(HOME_SHELF_TYPES.media), media: isMediaList }),
)

export type HomeShelf = Infer<typeof isHomeShelf>

// A music library's row on the home page: its albums, the one added or released last first, one cover for each.
export const isAlbumShelf = object({ libraryId: isNumber, albums: isAlbumList })

export type AlbumShelf = Infer<typeof isAlbumShelf>

// What one library's row on Home holds: a video library's shelf, or a music library's albums.
export const HOME_ROW_TYPES = { ...HOME_SHELF_TYPES, albums: 'albums' } as const

/**
 * `GET /api/home/rows/:id?order=`: one library's row on Home, read on its own so a client asks
 * only for the rows on its screen. Its `type` says what it holds, so a client draws it by type
 * and never asks which kind of library it came from.
 */
export const isHomeRow = union(
  isHomeShelf,
  object({ libraryId: isNumber, type: literal(HOME_ROW_TYPES.albums), albums: isAlbumList }),
)

export type HomeRow = Infer<typeof isHomeRow>

/**
 * `GET /api/home/albums?order=`: a shelf of albums for each music library, as
 * the side menu orders them, the newest arrivals first when no order is named. Read apart from the shelves, which keep each
 * music library's files for the clients that do not draw albums.
 */
export const isAlbumShelves = listOf(isAlbumShelf)

/**
 * A video, and the item whose poster its card shows: the movie, or an
 * episode's season (else its show); null for a file matched to none.
 */
export const isPosterEntry = object({ media: isMediaItem, poster: nullable(isItemSummary) })

export type PosterEntry = Infer<typeof isPosterEntry>

/**
 * `GET /api/favourites`: every favourite with its poster, most recently
 * marked first. A library's own favourites and videos in progress come the
 * same way.
 */
export const isPosterEntries = listOf(isPosterEntry)

/**
 * `GET /api/favourites/titles`: every show and season marked a favourite,
 * most recently marked first. Videos are favourites by file, in
 * `GET /api/favourites`.
 */
export const isFavouriteTitles = listOf(isItemSummary)

/**
 * `GET /api/home?order=`: every video in progress, then each library's shelf in that order (the
 * newest arrivals when none is named), as the side menu orders them.
 */
export const isHome = object({
  // Videos with a saved spot, the most recently watched first.
  inProgress: isPosterEntries,
  shelves: listOf(isHomeShelf),
})

export type Home = Infer<typeof isHome>

/**
 * `GET /api/home/search?q=`: a row for each library holding a match, as the
 * side menu orders them, and none for a library with nothing that matches.
 */
export const isHomeSearch = listOf(isHomeShelf)

export type HomeSearch = Infer<typeof isHomeSearch>

/**
 * What a hero entry can be: a library shelf's two kinds, and an album from a
 * music library, which only the hero lays out on its own.
 */
export const HERO_TYPES = { ...HOME_SHELF_TYPES, albums: 'albums' } as const

/**
 * One title in home's hero: a show with what its card shows, a movie's best
 * file, or an album, in the library that holds it, and the line the hero
 * reads under its title (a film's or show's summary, else its tagline; an
 * album's artists).
 */
export const isHeroEntry = union(
  object({
    libraryId: isNumber,
    type: literal(HERO_TYPES.shows),
    entry: isShowEntry,
    line: nullable(isString),
  }),
  object({
    libraryId: isNumber,
    type: literal(HERO_TYPES.media),
    media: isMediaItem,
    line: nullable(isString),
  }),
  object({
    libraryId: isNumber,
    type: literal(HERO_TYPES.albums),
    album: isAlbumSummary,
    line: nullable(isString),
  }),
)

export type HeroEntry = Infer<typeof isHeroEntry>

/**
 * `GET /api/home/hero`: the titles home's hero takes turns with. The admin's
 * curation, exactly and in its order, when there is one, else each included
 * library's newest released title, a round at a time; never more than the
 * server's `HERO_COUNT`.
 */
export const isHero = listOf(isHeroEntry)

export type Hero = Infer<typeof isHero>

// What a curated title is: a movie or show by its item id, or an album by its own.
export const HERO_PICK_KINDS = { item: 'item', album: 'album' } as const

export const isHeroPickKind = oneOf(Object.values(HERO_PICK_KINDS))

/**
 * One title the admin curated for the hero, and the quality of it the admin
 * chose to showcase where it is held in more than one: `libraryId` is the
 * library whose copy the hero shows, and `mediaId` a movie's file in it. Once
 * that file is gone the hero shows the library's best, and with neither, or
 * once both are gone, the best in the first library holding the title.
 */
export const isHeroPick = object({
  kind: isHeroPickKind,
  id: isNumber,
  mediaId: optional(nullable(isNumber)),
  libraryId: optional(nullable(isNumber)),
})

export type HeroPick = Infer<typeof isHeroPick>

type SamePickProps = { a: HeroPick; b: HeroPick }

// Whether two picks name the same title.
export const isSamePick = ({ a, b }: SamePickProps): boolean => a.kind === b.kind && a.id === b.id

// Whether two picks name the same version of the same title: the same file of a movie, the same library's show.
export const isSameVersion = ({ a, b }: SamePickProps): boolean =>
  isSamePick({ a, b }) &&
  (a.mediaId ?? null) === (b.mediaId ?? null) &&
  (a.libraryId ?? null) === (b.libraryId ?? null)

// The pick an entry stands for, with its library and a movie's with the file it shows; null for a file matched to no item, which the hero never holds.
export const heroPickOf = (entry: HeroEntry): HeroPick | null => {
  switch (entry.type) {
    case HERO_TYPES.shows:
      return { kind: HERO_PICK_KINDS.item, id: entry.entry.show.id, libraryId: entry.libraryId }
    case HERO_TYPES.media:
      return entry.media.item
        ? {
            kind: HERO_PICK_KINDS.item,
            id: entry.media.item.id,
            mediaId: entry.media.id,
            libraryId: entry.libraryId,
          }
        : null
    case HERO_TYPES.albums:
      return { kind: HERO_PICK_KINDS.album, id: entry.album.id }
    default: {
      const unknown: never = entry
      return unknown
    }
  }
}

/**
 * The file that says what quality an entry is in: a movie's own, or the
 * episode a show plays next in its library; null for an album or a show
 * with nothing left to watch.
 */
export const heroQualityFile = (entry: HeroEntry): MediaItem | null => {
  switch (entry.type) {
    case HERO_TYPES.shows:
      return entry.entry.next
    case HERO_TYPES.media:
      return entry.media
    case HERO_TYPES.albums:
      return null
    default: {
      const unknown: never = entry
      return unknown
    }
  }
}

// The picks a lineup stands for, in its order, so it can be sent back changed.
export const heroPicksOf = (hero: Hero): HeroPick[] =>
  hero.flatMap((entry) => heroPickOf(entry) ?? [])

/**
 * `GET /api/hero/curation`: the hero's lineup as the admin edits it. With
 * `isCurated` the entries are the curation, else the default lineup; `limit`
 * is how many titles the hero holds at most.
 */
export const isHeroCuration = object({
  isCurated: isBoolean,
  entries: isHero,
  limit: isNumber,
})

export type HeroCuration = Infer<typeof isHeroCuration>

// `PUT /api/hero/curation`: the whole curation, in order; none goes back to the default lineup.
export const isHeroCurationChange = object({ picks: listOf(isHeroPick) })

export type HeroCurationChange = Infer<typeof isHeroCurationChange>
