import { isItemSummary, isMediaItem, isMediaList, isShowEntry } from '@/contract/items'
import { isJumpField } from '@/contract/sorting'
import {
  type Infer,
  isString,
  isStringArray,
  listOf,
  nullable,
  object,
  oneOf,
  optional,
  wholeNumberIn,
} from '@/schema'

// A count or a place in a listing: a whole number from 0.
const isPlace = wholeNumberIn({ min: 0 })

/**
 * A page of a movie or video library's listing: `GET /api/libraries/:id/media/page`,
 * the entries from `offset` in the order, search and deal `/media` lists them in.
 */
export const isMediaPage = object({
  // How many entries the whole searched listing holds, so a client can lay out every card's place.
  total: isPlace,
  items: isMediaList,
})

export type MediaPage = Infer<typeof isMediaPage>

// A page of a TV library's shows: `GET /api/libraries/:id/shows/page`, as `isMediaPage` is of videos.
export const isShowPage = object({
  // How many shows the whole searched listing holds; the files no show was found for are the index's.
  total: isPlace,
  shows: listOf(isShowEntry),
})

export type ShowPage = Infer<typeof isShowPage>

// One season of a TV library, as its Seasons view lists it.
export const isSeasonEntry = object({
  // The show it belongs to, whose poster it wears.
  show: isItemSummary,
  // Its number; 0 is the show's specials.
  season: isPlace,
  // How many of its episodes are on disk.
  episodes: isPlace,
  // What Play starts: its first episode not yet watched, else its first.
  next: nullable(isMediaItem),
})

export type SeasonEntry = Infer<typeof isSeasonEntry>

/**
 * A page of a TV library's seasons: `GET /api/libraries/:id/seasons/page`, its shows in the
 * order and search `/shows` lists them in, each one's seasons by number with its specials last.
 */
export const isSeasonPage = object({
  // How many seasons the whole searched listing holds.
  total: isPlace,
  seasons: listOf(isSeasonEntry),
})

export type SeasonPage = Infer<typeof isSeasonPage>

// One step of a listing's jump strip, as the index answers it.
export const isJumpMark = object({
  key: isString,
  // What the strip shows: `A`, `70`, `4K`, `2020`, `Oct 2026`.
  label: isString,
  // What it is called aloud: `70 to 75 Mb/s`, `October 2026`.
  name: isString,
  // The place in the listing of the first entry under it; null for a mark no entry is under, which cannot be pressed.
  at: nullable(isPlace),
})

export type JumpMark = Infer<typeof isJumpMark>

// A listing's jump strip: what it jumps by, the unit its numbers count in, and its marks in the listing's order.
export const isJumpStrip = object({
  field: isJumpField,
  unit: nullable(isString),
  marks: listOf(isJumpMark),
})

export type JumpStrip = Infer<typeof isJumpStrip>

/**
 * What a library's videos need of the whole listing without reading it:
 * `GET /api/libraries/:id/media/index`, how many entries it holds and its
 * jump strip, null where `jumpScale` draws none (a random order).
 */
export const isListingIndex = object({
  total: isPlace,
  jumps: nullable(isJumpStrip),
})

export type ListingIndex = Infer<typeof isListingIndex>

/**
 * A TV library's index: `GET /api/libraries/:id/shows/index`, as
 * `isListingIndex` with the files no show was found for, which the shows
 * level draws after the shows. A mark's `at` counts through the shows, then
 * those files: one at `total` or past it is `unmatched[at - total]`. No
 * jumps for a random order, nor for an order by when files changed.
 */
export const isShowListingIndex = object({
  total: isPlace,
  jumps: nullable(isJumpStrip),
  unmatched: isMediaList,
})

export type ShowListingIndex = Infer<typeof isShowListingIndex>

// What a library's listing can be narrowed by, in the order a menu lists them.
export const LISTING_FILTERS = {
  watched: 'watched',
  genre: 'genre',
  decade: 'decade',
  resolution: 'resolution',
  score: 'score',
  studio: 'studio',
} as const

export const isListingFilter = oneOf(Object.values(LISTING_FILTERS))

export type ListingFilter = Infer<typeof isListingFilter>

// How far through a title an account is, as the watched filter tells it.
export const WATCHED_FILTERS = {
  unwatched: 'unwatched',
  inProgress: 'inProgress',
  finished: 'finished',
} as const

export type WatchedFilter = (typeof WATCHED_FILTERS)[keyof typeof WATCHED_FILTERS]

/**
 * The values picked of each filter. A title is listed when it has any one of a filter's values,
 * for every filter with a value picked.
 */
export const isListingFilters = object({
  [LISTING_FILTERS.watched]: optional(isStringArray),
  [LISTING_FILTERS.genre]: optional(isStringArray),
  [LISTING_FILTERS.decade]: optional(isStringArray),
  [LISTING_FILTERS.resolution]: optional(isStringArray),
  [LISTING_FILTERS.score]: optional(isStringArray),
  [LISTING_FILTERS.studio]: optional(isStringArray),
})

export type ListingFilters = Infer<typeof isListingFilters>

// One value a filter offers.
export const isFilterChoice = object({
  value: isString,
  label: isString,
  // How many titles picking it alone would list, under what the other filters have picked.
  count: isPlace,
})

export type FilterChoice = Infer<typeof isFilterChoice>

/**
 * What a library's listing can be narrowed by: `GET /api/libraries/:id/filters`, asked with the
 * listing's own search and filters. Every value the searched listing holds is there whatever is
 * picked, in one order, so a menu's lines stay where they are as its counts change.
 */
export const isListingFacets = object({
  // How many titles the search finds, and how many of them the filters list.
  whole: isPlace,
  total: isPlace,
  filters: listOf(object({ filter: isListingFilter, choices: listOf(isFilterChoice) })),
})

export type ListingFacets = Infer<typeof isListingFacets>
