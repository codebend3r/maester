import { MEDIA_SORTS, isListingFilters, isMediaSort } from '@/contract'
import { FILTERS_PARAM, filtersFrom, filtersParams, narrowedBy } from '@/listingFilters'
import { fromQueryString, toQueryString } from '@/query'
import { type Infer, isNumber, isString, object, optional } from '@/schema'

// What a client asks a library's listing for; anything left out takes its default.
export const isMediaListOptions = object({
  search: optional(isString),
  sort: optional(isMediaSort),
  // Only counts with a random sort: the same seed deals the same order.
  seed: optional(isNumber),
  filters: optional(isListingFilters),
})

export type MediaListOptions = Infer<typeof isMediaListOptions>

// A listing's options as the server reads them, every one filled in but the filters, there only with something picked.
export type MediaListParams = Required<Omit<MediaListOptions, 'filters'>> &
  Pick<MediaListOptions, 'filters'>

/**
 * The `?q=&sort=&seed=&filters=` a library's videos and shows are listed by: written
 * by the client and read back by the server, so the two agree on it.
 */
const mediaListParams = ({
  search = '',
  sort = MEDIA_SORTS.title,
  seed,
  filters = {},
}: MediaListOptions): Record<string, string> => ({
  sort,
  ...(sort === MEDIA_SORTS.random && seed !== undefined ? { seed: String(seed) } : {}),
  ...(search.trim() ? { q: search.trim() } : {}),
  ...filtersParams(filters),
})

export const mediaListQuery = {
  // The query's parameters, before they are written out.
  params: mediaListParams,

  encode: (options: MediaListOptions): string => toQueryString(mediaListParams(options)),

  // Takes a query string, or the record a server framework parsed it into.
  decode: (query: string | Record<string, unknown>): MediaListParams => {
    const params: Record<string, unknown> = isString(query) ? fromQueryString(query) : query
    const seed = isString(params.seed) ? Number.parseInt(params.seed, 10) : Number.NaN
    return {
      search: isString(params.q) ? params.q : '',
      sort: isMediaSort(params.sort) ? params.sort : MEDIA_SORTS.title,
      seed: Number.isInteger(seed) ? seed : 0,
      ...narrowedBy(filtersFrom(params[FILTERS_PARAM])),
    }
  },
}

// How many cards a page of a library's listing holds unless it asks, and the most it may ask for.
export const LISTING_PAGE = { size: 60, most: 200 } as const

// The query keys a page of a listing adds to its search, sort and seed.
export const LISTING_PAGE_PARAMS = { offset: 'offset', limit: 'limit' } as const

// A page of a library's listing a client asks for: where it starts and how many it holds.
export const isListingPageOptions = object({
  ...isMediaListOptions.shape,
  // How many entries of the listing come before it.
  offset: optional(isNumber),
  // How many it holds, up to `LISTING_PAGE.most`.
  limit: optional(isNumber),
})

export type ListingPageOptions = Infer<typeof isListingPageOptions>

// A page's options as the server reads them, every one filled in and held to its bounds.
export type ListingPageParams = MediaListParams &
  Required<Pick<ListingPageOptions, 'offset' | 'limit'>>

// A whole number from 0 a query value holds, or null for none or anything else.
const placeOf = (value: unknown): number | null => {
  const parsed = isString(value) && /^\d+$/.test(value) ? Number(value) : Number.NaN
  return Number.isSafeInteger(parsed) ? parsed : null
}

/**
 * The `?q=&sort=&seed=&filters=&offset=&limit=` a page of a library's videos or shows
 * is asked by: `mediaListQuery`'s, and where the page starts and how many it
 * holds, from 1 to `LISTING_PAGE.most`, `LISTING_PAGE.size` when left out.
 */
const listingPageParams = ({
  offset = 0,
  limit,
  ...options
}: ListingPageOptions): Record<string, string> => ({
  ...mediaListParams(options),
  ...(offset === 0 ? {} : { [LISTING_PAGE_PARAMS.offset]: String(offset) }),
  ...(limit === undefined ? {} : { [LISTING_PAGE_PARAMS.limit]: String(limit) }),
})

export const listingPageQuery = {
  // The query's parameters, before they are written out.
  params: listingPageParams,

  encode: (options: ListingPageOptions): string => toQueryString(listingPageParams(options)),

  // Takes a query string, or the record a server framework parsed it into.
  decode: (query: string | Record<string, unknown>): ListingPageParams => {
    const params: Record<string, unknown> = isString(query) ? fromQueryString(query) : query
    const limit = placeOf(params[LISTING_PAGE_PARAMS.limit])
    return {
      ...mediaListQuery.decode(params),
      offset: placeOf(params[LISTING_PAGE_PARAMS.offset]) ?? 0,
      limit: limit === null ? LISTING_PAGE.size : Math.min(Math.max(limit, 1), LISTING_PAGE.most),
    }
  },
}
