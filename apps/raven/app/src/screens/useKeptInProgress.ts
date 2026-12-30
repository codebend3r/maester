import {
  LISTING_FILTERS,
  LISTING_PAGE,
  type Library,
  type ListingFacets,
  type ListingFilters,
  MEDIA_SORTS,
  type MediaItem,
  type PosterEntry,
  WATCHED_FILTERS,
  artItemIdOf,
  listingPageOffset,
  listsShows,
  pickedCount,
} from '@raven/core'
import { useQueries } from '@tanstack/react-query'

import type { AppQueries } from '@/queries/useAppQueries'
import { useListingFacets } from '@/screens/LibraryFilters'

const itemKeyOf = (itemId: number): string => `item:${itemId}`

type TitleKeyOfProps = Pick<MediaItem, 'id' | 'item'>

/**
 * The title a video belongs to, as a listing holds it: its show, or its movie whichever of its
 * files is under way, or the file itself where no title was found for it.
 */
const titleKeyOf = ({ id, item }: TitleKeyOfProps): string =>
  item === null ? `media:${id}` : itemKeyOf(artItemIdOf(item))

// The filters over what is in progress alone.
const inProgressOnly = (filters: ListingFilters): ListingFilters => ({
  ...filters,
  [LISTING_FILTERS.watched]: [WATCHED_FILTERS.inProgress],
})

// What the page can be narrowed by: all a library can, but whether it is watched, which the page has settled.
const withoutWatched = (facets: ListingFacets): ListingFacets => ({
  ...facets,
  filters: facets.filters.filter(({ filter }) => filter !== LISTING_FILTERS.watched),
})

type UseKeptInProgressProps = {
  queries: AppQueries['queries']
  library: Library
  // What is in progress, in the server's order.
  entries: readonly PosterEntry[]
  filters: ListingFilters
}

type KeptInProgress = {
  // What the page can be narrowed by; null until it is read.
  facets: ListingFacets | null
  // The entries the filters keep, every one with nothing picked; null while that is read.
  kept: readonly PosterEntry[] | null
}

/**
 * What the filters keep of a library's videos in progress. What is in progress is listed by its
 * videos and says nothing a filter asks, so the library's own listing, narrowed to what is in
 * progress, says which titles stay.
 */
export const useKeptInProgress = ({
  queries,
  library,
  entries,
  filters,
}: UseKeptInProgressProps): KeptInProgress => {
  const narrowed = inProgressOnly(filters)
  const facets = useListingFacets({ queries, library, search: '', filters: narrowed })
  const isNarrowed = pickedCount(filters) > 0
  const isShows = listsShows(library.settings.kind)
  const pages = isNarrowed
    ? Array.from({ length: Math.ceil((facets?.total ?? 0) / LISTING_PAGE.size) }, (_, page) => ({
        libraryId: library.id,
        search: '',
        sort: MEDIA_SORTS.title,
        seed: 0,
        offset: listingPageOffset(page),
        filters: narrowed,
      }))
    : []
  const videos = useQueries({
    queries: isShows ? [] : pages.map((page) => queries.mediaPageQuery(page)),
  })
  const shows = useQueries({
    queries: isShows ? pages.map((page) => queries.showPageQuery(page)) : [],
  })
  const offered = facets && withoutWatched(facets)
  if (!isNarrowed) return { facets: offered, kept: entries }
  const isReading = facets === null || [...videos, ...shows].some(({ data }) => data === undefined)
  if (isReading) return { facets: offered, kept: null }
  const titles = new Set([
    ...videos.flatMap(({ data }) => (data?.items ?? []).map(titleKeyOf)),
    ...shows.flatMap(({ data }) => (data?.shows ?? []).map(({ show }) => itemKeyOf(show.id))),
  ])
  return { facets: offered, kept: entries.filter(({ media }) => titles.has(titleKeyOf(media))) }
}
