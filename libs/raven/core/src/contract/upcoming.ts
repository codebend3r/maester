import { isMatchItemType, isRating } from '@/contract/items'
import {
  type Infer,
  defaulted,
  optional,
  isNumber,
  isString,
  listOf,
  nullable,
  object,
  oneOf,
  wholeNumberIn,
} from '@/schema'

// Where the server answers with the popular titles out lately or still to come.
export const UPCOMING_PATH = '/api/upcoming'

// Coming soon's shelves, each also a page of its own.
export const UPCOMING_SHELVES = {
  movies: 'movies',
  shows: 'shows',
  documentaries: 'documentaries',
  anime: 'anime',
} as const

export type UpcomingShelf = (typeof UPCOMING_SHELVES)[keyof typeof UPCOMING_SHELVES]

export const isUpcomingShelf = oneOf(Object.values(UPCOMING_SHELVES))

// The parameters of a shelf's own pages: which shelf, and the cursor a page before answered as `next`.
export const UPCOMING_PARAMS = { shelf: 'shelf', after: 'after' } as const

// Where the server answers with one shelf a page at a time, the most popular first.
export const UPCOMING_SHELF_PATH = `${UPCOMING_PATH}/:${UPCOMING_PARAMS.shelf}` as const

// How many titles the server sends for each of Coming soon's shelves: two rows of eight, or one.
export const UPCOMING_SHELF_SIZES = {
  [UPCOMING_SHELVES.movies]: 16,
  [UPCOMING_SHELVES.shows]: 16,
  [UPCOMING_SHELVES.documentaries]: 8,
  [UPCOMING_SHELVES.anime]: 8,
} as const satisfies Record<UpcomingShelf, number>

/**
 * How many rows of posters each shelf shows on Discover before its own page, however many fit
 * across: two of movies and of TV shows, one of documentaries and of anime. A TV's shelves are
 * one row each, whatever this says.
 */
export const UPCOMING_SHELF_ROWS = {
  [UPCOMING_SHELVES.movies]: 2,
  [UPCOMING_SHELVES.shows]: 2,
  [UPCOMING_SHELVES.documentaries]: 1,
  [UPCOMING_SHELVES.anime]: 1,
} as const satisfies Record<UpcomingShelf, number>

// How many titles a page of a shelf of its own holds at most.
export const UPCOMING_PAGE_SIZE = 20

// What a title out lately or still to come is, as its own page names it and Requests shelves it.
export const UPCOMING_KINDS = {
  movie: 'movie',
  show: 'show',
  documentary: 'documentary',
  animeMovie: 'animeMovie',
  animeShow: 'animeShow',
} as const

export type UpcomingKind = (typeof UPCOMING_KINDS)[keyof typeof UPCOMING_KINDS]

export const isUpcomingKind = oneOf(Object.values(UPCOMING_KINDS))

// A Metacritic score, its Metascore out of 100.
export const isMetascore = wholeNumberIn({ min: 0, max: 100 })

/**
 * A popular movie or show TMDB says is out lately or still to come. Its
 * `metacritic` is its Metascore once it is out and OMDb has one, null while
 * there is none (always for a title still to come); an older server leaves
 * it out. Its `ratings` are every score it has once it is out, the Metascore
 * among them, one a source; none for a title still to come or from an older
 * server.
 */
export const isUpcomingTitle = object({
  type: isMatchItemType,
  tmdbId: isString,
  title: isString,
  // `YYYY-MM-DD`: a movie's release, or a show's first episode.
  released: isString,
  // TMDB's poster path, served through `/api/images/poster`.
  poster: isString,
  // What it is, which a request cart keeps; an older server leaves it out.
  kind: optional(isUpcomingKind),
  metacritic: optional(nullable(isMetascore)),
  ratings: defaulted({ guard: listOf(isRating), fallback: [] }),
})

export type UpcomingTitle = Infer<typeof isUpcomingTitle>

// `titles` with each movie or show once, where it first comes: TMDB can list one twice.
export const uniqueUpcomingTitles = <Title extends Pick<UpcomingTitle, 'type' | 'tmdbId'>>(
  titles: readonly Title[],
): Title[] =>
  titles.filter(
    (title, index) =>
      titles.findIndex((other) => other.type === title.type && other.tmdbId === title.tmdbId) ===
      index,
  )

/**
 * Requests' shelves of titles out lately or still to come, the most popular
 * first in each: movies and shows that are neither documentary nor anime,
 * then the documentaries of both kinds, then the anime of both kinds. An
 * older server sends no anime.
 */
export const isUpcoming = object({
  movies: listOf(isUpcomingTitle),
  shows: listOf(isUpcomingTitle),
  documentaries: listOf(isUpcomingTitle),
  anime: defaulted({ guard: listOf(isUpcomingTitle), fallback: [] }),
})

export type Upcoming = Infer<typeof isUpcoming>

/**
 * A page of one shelf, the most popular first, carrying on from the titles
 * Coming soon's own page shows of it. `next` is the cursor for the
 * page after it, null on the last; a page may hold fewer than
 * `UPCOMING_PAGE_SIZE` titles and still have one after it.
 */
export const isUpcomingPage = object({
  titles: listOf(isUpcomingTitle),
  next: nullable(isString),
})

export type UpcomingPage = Infer<typeof isUpcomingPage>

// Where the server searches all of TMDB for movies and shows, those a library holds among them.
export const UPCOMING_SEARCH_PATH = `${UPCOMING_PATH}/search` as const

// The search's query parameter: the words to look for.
export const UPCOMING_SEARCH_PARAM = 'q'

// How many titles no library holds an upcoming search answers at most, and how many a library does.
export const UPCOMING_SEARCH_SIZE = 20

/**
 * A movie or show a search found. `libraryItemId` is the library's item for
 * it, whose page opens it, or null while no library the caller sees holds
 * it. An older server finds only titles no library holds, and leaves it out.
 */
export const isFoundTitle = object({
  ...isUpcomingTitle.shape,
  libraryItemId: defaulted({ guard: nullable(isNumber), fallback: null }),
})

export type FoundTitle = Infer<typeof isFoundTitle>

/**
 * What an upcoming search found: movies and shows on TMDB with a poster, in
 * a library or not, out already or still to come, the most popular first.
 */
export const isUpcomingSearch = object({
  titles: listOf(isFoundTitle),
})

export type UpcomingSearch = Infer<typeof isUpcomingSearch>
