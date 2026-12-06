import { ITEM_TYPES, type MatchItemType, UPCOMING_SHELVES, type UpcomingShelf } from '@raven/core'
import { UPCOMING_LISTS, type UpcomingList } from '@/metadata/tmdbClient'

// How long one of Requests' reads of TMDB is served before TMDB is asked again.
export const UPCOMING_FRESH_MS = 6 * 60 * 60 * 1000

/**
 * How far back the shelves reach, so a popular title out in the last three
 * months sits among those still to come: as long as a film plays and comes
 * out to buy, and a new series' first season runs.
 */
export const RECENT_MS = 90 * 24 * 60 * 60 * 1000

// One of TMDB's discover lists a shelf reads: a kind of title, of one of the lists of titles out from a day on.
export type ShelfStream = { type: MatchItemType; list: UpcomingList }

// The lists each of Requests' shelves merges: documentaries and anime take both kinds.
export const SHELF_STREAMS = {
  [UPCOMING_SHELVES.movies]: [{ type: ITEM_TYPES.movie, list: UPCOMING_LISTS.general }],
  [UPCOMING_SHELVES.shows]: [{ type: ITEM_TYPES.show, list: UPCOMING_LISTS.general }],
  [UPCOMING_SHELVES.documentaries]: [
    { type: ITEM_TYPES.movie, list: UPCOMING_LISTS.documentaries },
    { type: ITEM_TYPES.show, list: UPCOMING_LISTS.documentaries },
  ],
  [UPCOMING_SHELVES.anime]: [
    { type: ITEM_TYPES.movie, list: UPCOMING_LISTS.anime },
    { type: ITEM_TYPES.show, list: UPCOMING_LISTS.anime },
  ],
} as const satisfies Record<UpcomingShelf, readonly ShelfStream[]>
