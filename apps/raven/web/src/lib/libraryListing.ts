import type { QueryClient, QueryKey } from '@tanstack/react-query'
import { type Library, type LibrarySettings, MEDIA_SORTS, listsShows } from '@raven/core'
import { LISTING_GC_MS } from '@raven/ui/headless'
import { ravenQueries } from '@/lib/queries'

// What of a library decides whether and how its listing is read ahead, so a scan's progress changes none of it.
export type ListedLibrary = Pick<Library, 'id'> & {
  settings: Pick<LibrarySettings, 'kind' | 'sort' | 'locked'>
}

export const listedLibraryOf = ({
  id,
  settings: { kind, sort, locked },
}: Library): ListedLibrary => ({ id, settings: { kind, sort, locked } })

/**
 * Whether a library's listing may be read ahead and kept on this device: not
 * one behind the PIN, which must be asked for each time, and not a random
 * sort, whose deal is picked by the page when it opens so nothing read
 * before could match it.
 */
export const isCacheable = (library: ListedLibrary): boolean =>
  !library.settings.locked && library.settings.sort !== MEDIA_SORTS.random

// The listing a library opens on: its own sort, nothing searched, and the seed every sort but random shares.
const listingOf = (library: ListedLibrary) => ({
  libraryId: library.id,
  search: '',
  sort: library.settings.sort,
  seed: 0,
})

// The cache key of the index of the listing a library opens on: its shows' for a TV library, its items' otherwise.
export const indexKeyOf = (library: ListedLibrary) =>
  listsShows(library.settings.kind)
    ? ravenQueries.showIndexQuery(listingOf(library)).queryKey
    : ravenQueries.mediaIndexQuery(listingOf(library)).queryKey

// The cache key of that listing's first page, the cards a library opens on.
export const firstPageKeyOf = (library: ListedLibrary) =>
  listsShows(library.settings.kind)
    ? ravenQueries.showPageQuery({ ...listingOf(library), offset: 0 }).queryKey
    : ravenQueries.mediaPageQuery({ ...listingOf(library), offset: 0 }).queryKey

type SeedQueryProps = {
  queryClient: QueryClient
  queryKey: QueryKey
  data: unknown
  updatedAt: number
}

/**
 * Puts what was read earlier in the cache as old as it was, unless it is
 * already there. With no one watching it yet it would be dropped in minutes,
 * so it is given the keep a listing read now gets.
 */
const seedQuery = ({ queryClient, queryKey, data, updatedAt }: SeedQueryProps): void => {
  if (queryClient.getQueryData(queryKey) !== undefined) return
  queryClient.setQueryData(queryKey, data, { updatedAt })
  queryClient.getQueryCache().find({ queryKey })?.setOptions({ gcTime: LISTING_GC_MS })
}

type SeedListingProps = {
  queryClient: QueryClient
  library: ListedLibrary
  // The listing's index and its first page, as they were read.
  index: unknown
  page: unknown
  updatedAt: number
}

// Puts the index and first page of the listing a library opens on back in the cache, so its page draws at once.
export const seedListing = ({
  queryClient,
  library,
  index,
  page,
  updatedAt,
}: SeedListingProps): void => {
  seedQuery({ queryClient, queryKey: indexKeyOf(library), data: index, updatedAt })
  seedQuery({ queryClient, queryKey: firstPageKeyOf(library), data: page, updatedAt })
}
