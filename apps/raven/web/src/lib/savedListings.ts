import type { QueryClient } from '@tanstack/react-query'
import {
  type ListingIndex,
  type MediaPage,
  type ShowListingIndex,
  type ShowPage,
  isListingIndex,
  isMediaPage,
  isNumber,
  isMediaSort,
  isShowListingIndex,
  isShowPage,
  isString,
  listOf,
  listsShows,
  object,
} from '@raven/core'
import { KEY_PREFIXES } from '@raven/ui/headless'
import {
  type ListedLibrary,
  firstPageKeyOf,
  indexKeyOf,
  isCacheable,
  seedListing,
} from '@/lib/libraryListing'
import { keepSaved } from '@/lib/keepSaved'
import type { ListingStore } from '@/lib/listingStore'
import { librariesQuery } from '@/lib/queries'
import { ravenVersion } from '@/lib/version'

// A saved listing older than this is not trusted to be worth showing first.
const MAX_AGE_MS = 24 * 60 * 60_000

// Whose listings these are when accounts are off.
export const OPEN_SCOPE = 'open'

const isIndex = (value: unknown): value is ListingIndex | ShowListingIndex =>
  isListingIndex(value) || isShowListingIndex(value)

const isPage = (value: unknown): value is MediaPage | ShowPage =>
  isMediaPage(value) || isShowPage(value)

/**
 * What is kept for one account: the listing each cacheable library opens
 * on, as its index and first page were last read, and the build that read it.
 */
const isRecord = object({
  version: isString,
  savedAt: isNumber,
  listings: listOf(
    object({
      libraryId: isNumber,
      sort: isMediaSort,
      updatedAt: isNumber,
      index: isIndex,
      page: isPage,
    }),
  ),
})

type SaveListingsProps = {
  store: ListingStore
  scope: string
  queryClient: QueryClient
  libraries: ListedLibrary[]
  now?: number
}

// Keeps the index and first page of every cacheable library's cached listing under `scope`.
export const saveListings = async ({
  store,
  scope,
  queryClient,
  libraries,
  now = Date.now(),
}: SaveListingsProps): Promise<void> => {
  const listings = libraries.filter(isCacheable).flatMap((library) => {
    const index = queryClient.getQueryData(indexKeyOf(library))
    const page = queryClient.getQueryData(firstPageKeyOf(library))
    const updatedAt = queryClient.getQueryState(indexKeyOf(library))?.dataUpdatedAt
    return index === undefined || page === undefined || updatedAt === undefined
      ? []
      : [{ libraryId: library.id, sort: library.settings.sort, updatedAt, index, page }]
  })
  await store.write({ scope, record: { version: ravenVersion, savedAt: now, listings } })
}

type RestoreListingsProps = {
  store: ListingStore
  scope: string
  queryClient: QueryClient
  libraries: ListedLibrary[]
  now?: number
}

/**
 * Puts the saved listings' indexes and first pages back in the cache, as old
 * as they were when read so the page still asks again. Only a library that
 * is still there, still cacheable and still sorted the way it was is
 * restored, and nothing replaces what was already read this visit.
 */
export const restoreListings = async ({
  store,
  scope,
  queryClient,
  libraries,
  now = Date.now(),
}: RestoreListingsProps): Promise<void> => {
  const record = await store.read(scope)
  if (!isRecord(record) || record.version !== ravenVersion || now - record.savedAt > MAX_AGE_MS) {
    return
  }
  const current = new Map(libraries.filter(isCacheable).map((library) => [library.id, library]))
  record.listings.forEach(({ libraryId, sort, updatedAt, index, page }) => {
    const library = current.get(libraryId)
    if (library == null || library.settings.sort !== sort) return
    const isShows = listsShows(library.settings.kind)
    if (isShowListingIndex(index) !== isShows || isShowPage(page) !== isShows) return
    seedListing({ queryClient, library, index, page, updatedAt })
  })
}

type KeepListingsSavedProps = {
  store: ListingStore
  scope: string
  queryClient: QueryClient
}

// Saves the listings again after the libraries are read, so a scan's polling writes once, not on every poll.
export const keepListingsSaved = ({
  store,
  scope,
  queryClient,
}: KeepListingsSavedProps): (() => void) =>
  keepSaved({
    queryClient,
    isSaved: (query) => query.queryKey[0] === KEY_PREFIXES.libraries[0],
    save: () =>
      saveListings({
        store,
        scope,
        queryClient,
        libraries: queryClient.getQueryData(librariesQuery.queryKey) ?? [],
      }),
  })

type KeepListingsProps = {
  store: ListingStore
  scope: string
  queryClient: QueryClient
  libraries: ListedLibrary[]
  signal: AbortSignal
}

/**
 * Puts back what was saved, then keeps the cache saved until `signal` aborts. A library is read
 * only when its page is opened, never ahead in the background: that spent the server's one
 * database thread on libraries no one was looking at.
 */
export const keepListings = async ({
  store,
  scope,
  queryClient,
  libraries,
  signal,
}: KeepListingsProps): Promise<void> => {
  await restoreListings({ store, scope, queryClient, libraries })
  if (signal.aborted) return
  signal.addEventListener('abort', keepListingsSaved({ store, scope, queryClient }), { once: true })
}
