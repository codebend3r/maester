import { SORT_DIRECTIONS, type SortDirection, isSortDirection } from '@/contract/sorting'
import { fromQueryString, toQueryString } from '@/query'
import { type Infer, isBoolean, isNumber, isString, object, oneOf, optional } from '@/schema'

// The orders a music listing comes in: albums and tracks alike, artists by name.
export const MUSIC_SORTS = {
  title: 'title',
  artist: 'artist',
  year: 'year',
  added: 'added',
  release: 'release',
  played: 'played',
  plays: 'plays',
  random: 'random',
  modified: 'modified',
  size: 'size',
} as const

export const MUSIC_LIST_PARAMS = {
  sort: 'sort',
  order: 'order',
  seed: 'seed',
  byAlbum: 'byAlbum',
} as const

export const MUSIC_DEFAULT_ORDERS = {
  [MUSIC_SORTS.title]: SORT_DIRECTIONS.ascending,
  [MUSIC_SORTS.artist]: SORT_DIRECTIONS.ascending,
  [MUSIC_SORTS.year]: SORT_DIRECTIONS.ascending,
  [MUSIC_SORTS.added]: SORT_DIRECTIONS.descending,
  [MUSIC_SORTS.release]: SORT_DIRECTIONS.descending,
  [MUSIC_SORTS.played]: SORT_DIRECTIONS.descending,
  [MUSIC_SORTS.plays]: SORT_DIRECTIONS.descending,
  [MUSIC_SORTS.random]: SORT_DIRECTIONS.ascending,
  [MUSIC_SORTS.modified]: SORT_DIRECTIONS.descending,
  [MUSIC_SORTS.size]: SORT_DIRECTIONS.descending,
} as const

export const isMusicSort = oneOf(Object.values(MUSIC_SORTS))

export type MusicSort = Infer<typeof isMusicSort>

// What each order is called in a sort menu, on the web and in the apps alike.
export const MUSIC_SORT_LABELS = {
  [MUSIC_SORTS.title]: 'Title',
  [MUSIC_SORTS.artist]: 'Album Artist',
  [MUSIC_SORTS.year]: 'Year',
  [MUSIC_SORTS.added]: 'Date Added',
  [MUSIC_SORTS.release]: 'Release Date',
  [MUSIC_SORTS.played]: 'Date Played',
  [MUSIC_SORTS.plays]: 'Plays',
  [MUSIC_SORTS.random]: 'Randomly',
  [MUSIC_SORTS.modified]: 'Date Modified',
  [MUSIC_SORTS.size]: 'File Size',
} as const satisfies Record<MusicSort, string>

// What each direction of a music sort is called, on the button that reverses it.
export const MUSIC_ORDER_LABELS = {
  [SORT_DIRECTIONS.ascending]: 'Ascending',
  [SORT_DIRECTIONS.descending]: 'Descending',
} as const satisfies Record<SortDirection, string>

// The most tracks one page of a listing holds, and what a page holds when none is asked for.
export const MUSIC_PAGE = { most: 500, fallback: 200 } as const

// How many seeds a random listing is dealt by: the server reads none past the last.
export const MUSIC_SEEDS = 1_000_000

// A seed for a random listing, new each time: the same seed deals the same order.
export const randomMusicSeed = (): number => Math.floor(Math.random() * MUSIC_SEEDS)

// What a client asks a music listing for; anything left out takes its default.
export const isMusicListOptions = object({
  search: optional(isString),
  sort: optional(isMusicSort),
  order: optional(isSortDirection),
  // Stable across pages and between the album grid and Play.
  seed: optional(isNumber),
  byAlbum: optional(isBoolean),
  // How many entries a page holds, up to `MUSIC_PAGE.most`; only the track listing pages.
  limit: optional(isNumber),
  // How many entries to skip, for the next page.
  offset: optional(isNumber),
})

export type MusicListOptions = Infer<typeof isMusicListOptions>

// A music listing's options as the server reads them, every one filled in.
export type MusicListParams = Required<
  Pick<MusicListOptions, 'search' | 'sort' | 'limit' | 'offset'>
> &
  Pick<MusicListOptions, 'order' | 'seed' | 'byAlbum'>

const wholeNumber = (value: unknown): number | null => {
  const parsed = isString(value) ? Number.parseInt(value, 10) : Number.NaN
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : null
}

/**
 * The `?q=&sort=&limit=&offset=` a library's artists, albums and tracks are
 * listed by: written by the client and read back by the server, so the two
 * agree on it.
 */
const musicListParams = ({
  search = '',
  sort = MUSIC_SORTS.title,
  limit,
  offset,
  order,
  seed,
  byAlbum,
}: MusicListOptions): Record<string, string> => ({
  sort,
  ...(byAlbum === undefined ? {} : { [MUSIC_LIST_PARAMS.byAlbum]: String(Number(byAlbum)) }),
  ...(order === undefined ? {} : { [MUSIC_LIST_PARAMS.order]: order }),
  ...(seed === undefined ? {} : { [MUSIC_LIST_PARAMS.seed]: String(seed) }),
  ...(limit === undefined ? {} : { limit: String(limit) }),
  ...(offset === undefined || offset === 0 ? {} : { offset: String(offset) }),
  ...(search.trim() ? { q: search.trim() } : {}),
})

export const musicListQuery = {
  // The query's parameters, before they are written out.
  params: musicListParams,

  encode: (options: MusicListOptions): string => toQueryString(musicListParams(options)),

  // Takes a query string, or the record a server framework parsed it into.
  decode: (query: string | Record<string, unknown>): MusicListParams => {
    const params: Record<string, unknown> = isString(query) ? fromQueryString(query) : query
    const limit = wholeNumber(params.limit)
    const order = params[MUSIC_LIST_PARAMS.order]
    const seed = wholeNumber(params[MUSIC_LIST_PARAMS.seed])
    return {
      ...(params[MUSIC_LIST_PARAMS.byAlbum] === '1' ? { byAlbum: true } : {}),
      ...(isSortDirection(order) ? { order } : {}),
      ...(seed === null ? {} : { seed: Math.min(seed, MUSIC_SEEDS) }),
      search: isString(params.q) ? params.q : '',
      sort: isMusicSort(params.sort) ? params.sort : MUSIC_SORTS.title,
      limit: limit === null || limit === 0 ? MUSIC_PAGE.fallback : Math.min(limit, MUSIC_PAGE.most),
      offset: wholeNumber(params.offset) ?? 0,
    }
  },
}
