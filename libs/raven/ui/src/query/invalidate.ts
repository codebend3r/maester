import type { InvalidateQueryFilters, QueryClient } from '@tanstack/react-query'
import type { ItemDetails, Library, Saga, SagaBackdrop } from '@raven/core'
import { queryKeys } from '@/query/queryClient'

/**
 * What to read again after each kind of change, named for the change, so a
 * component says what happened rather than which caches it touches.
 */

type RefetchProps = {
  queryClient: QueryClient
  filters: readonly InvalidateQueryFilters[]
}

const refetch = ({ queryClient, filters }: RefetchProps): Promise<unknown> =>
  Promise.all(filters.map((filter) => queryClient.invalidateQueries(filter)))

// A file or show now points somewhere else: its pages, the listings and their counts.
export const afterMatch = (queryClient: QueryClient): Promise<unknown> =>
  refetch({
    queryClient,
    filters: [
      { queryKey: queryKeys.libraries },
      { queryKey: queryKeys.items },
      { queryKey: queryKeys.favourites },
      { queryKey: queryKeys.allMedia },
      { queryKey: queryKeys.home },
    ],
  })

type AfterLibraryDeletedProps = { queryClient: QueryClient; id: number }

// A library was deleted: the libraries list drops it at once, then reads again as after a save.
export const afterLibraryDeleted = ({
  queryClient,
  id,
}: AfterLibraryDeletedProps): Promise<unknown> => {
  queryClient.setQueryData<Library[]>(queryKeys.libraries, (libraries) =>
    libraries === undefined ? libraries : libraries.filter((library) => library.id !== id),
  )
  return afterLibrarySaved(queryClient)
}

/**
 * A library was created or its settings saved. Saved spots show or hide with
 * its progress setting, so cached videos and favourites are read again too.
 */
export const afterLibrarySaved = (queryClient: QueryClient): Promise<unknown> =>
  refetch({
    queryClient,
    filters: [
      { queryKey: queryKeys.libraries },
      { queryKey: queryKeys.allMedia },
      { queryKey: queryKeys.favourites },
      { queryKey: queryKeys.home },
    ],
  })

/**
 * Favourites were marked or unmarked, perhaps across libraries: everything
 * every library shows, each tab's menu among them, the favourites, the item
 * pages, home, and the videos themselves.
 */
export const afterFavourites = (queryClient: QueryClient): Promise<unknown> =>
  refetch({
    queryClient,
    filters: [
      { queryKey: queryKeys.libraries },
      { queryKey: queryKeys.favourites },
      { queryKey: queryKeys.items },
      { queryKey: queryKeys.home },
      { queryKey: queryKeys.allMedia },
    ],
  })

/**
 * Videos were marked watched or unwatched, in any library: the counts and
 * cards of everything every library shows, the item pages, home and its
 * up next, the favourites, the videos themselves, and the binge list, which
 * a show leaves for the history with its last episode.
 */
export const afterWatched = (queryClient: QueryClient): Promise<unknown> =>
  refetch({
    queryClient,
    filters: [
      { queryKey: queryKeys.libraries },
      { queryKey: queryKeys.items },
      { queryKey: queryKeys.home },
      { queryKey: queryKeys.favourites },
      { queryKey: queryKeys.allMedia },
      { queryKey: queryKeys.bingeState },
    ],
  })

// Another of the account's devices changed its binge list: the list, and Home, which leads with it.
export const afterBingeEvent = (queryClient: QueryClient): Promise<unknown> =>
  refetch({
    queryClient,
    filters: [{ queryKey: queryKeys.bingeState }, { queryKey: queryKeys.home }],
  })

// A notification was logged, here or by the server: the account's log.
export const afterNotification = (queryClient: QueryClient): Promise<unknown> =>
  refetch({ queryClient, filters: [{ queryKey: queryKeys.notifications }] })

// The admin changed the hero's lineup: the curation, and the hero it decides.
export const afterHeroCurated = (queryClient: QueryClient): Promise<unknown> =>
  refetch({
    queryClient,
    filters: [{ queryKey: queryKeys.heroCuration }, { queryKey: queryKeys.hero }],
  })

// Libraries were pinned or unpinned: the account's pins, which the side menu and home's shelves follow.
export const afterPins = (queryClient: QueryClient): Promise<unknown> =>
  refetch({ queryClient, filters: [{ queryKey: queryKeys.accountPins }] })

type AfterServersChangedProps = { queryClient: QueryClient; userId: string | null }

// The account's list of servers changed: the list, and its pins, which a removed server takes with it.
export const afterServersChanged = ({
  queryClient,
  userId,
}: AfterServersChangedProps): Promise<unknown> =>
  refetch({
    queryClient,
    filters: [
      { queryKey: queryKeys.accountServers(userId) },
      { queryKey: queryKeys.serverNames(userId) },
      { queryKey: queryKeys.accountPins },
    ],
  })

// The libraries were put in a new order: every library, and home, whose shelves follow it.
export const afterLibraryOrder = (queryClient: QueryClient): Promise<unknown> =>
  refetch({
    queryClient,
    filters: [{ queryKey: queryKeys.libraries }, { queryKey: queryKeys.home }],
  })

// A library was included in the hero or left out: every library, and the hero and its curation.
export const afterHeroLibraries = (queryClient: QueryClient): Promise<unknown> =>
  refetch({
    queryClient,
    filters: [
      { queryKey: queryKeys.libraries },
      { queryKey: queryKeys.hero },
      { queryKey: queryKeys.heroCuration },
    ],
  })

// A library was rescanned: every library and everything listed under them.
export const afterRescan = (queryClient: QueryClient): Promise<unknown> =>
  refetch({ queryClient, filters: [{ queryKey: queryKeys.libraries }] })

type AfterRematchProps = {
  queryClient: QueryClient
  libraryId: number
}

/**
 * A library's files not matched went back to TMDB: the libraries list for its
 * count, and its listings, which then poll while any file is pending.
 */
export const afterRematch = ({ queryClient, libraryId }: AfterRematchProps): Promise<unknown> =>
  refetch({
    queryClient,
    filters: [
      { queryKey: queryKeys.libraries, exact: true },
      { queryKey: queryKeys.showLists(libraryId) },
      { queryKey: queryKeys.mediaLists(libraryId) },
      { queryKey: queryKeys.unmatched(libraryId) },
    ],
  })

type AfterLibraryViewProps = {
  queryClient: QueryClient
  libraryId: number
}

// A library's sort, view or grouping was saved: the library, and the list the side menu reads.
export const afterLibraryView = ({
  queryClient,
  libraryId,
}: AfterLibraryViewProps): Promise<unknown> =>
  refetch({
    queryClient,
    filters: [
      { queryKey: queryKeys.library(libraryId), exact: true },
      { queryKey: queryKeys.libraries, exact: true },
    ],
  })

/**
 * Whose scores a library's rating sorts use was saved: the library, the side
 * menu's list, and its listings, which the server puts in that source's order.
 */
export const afterRatingsSource = ({
  queryClient,
  libraryId,
}: AfterLibraryViewProps): Promise<unknown> =>
  refetch({
    queryClient,
    filters: [
      { queryKey: queryKeys.library(libraryId), exact: true },
      { queryKey: queryKeys.libraries, exact: true },
      { queryKey: queryKeys.showLists(libraryId) },
      { queryKey: queryKeys.mediaLists(libraryId) },
    ],
  })

type AfterSagaBackdropProps = {
  queryClient: QueryClient
  libraryId: number
  sagaId: string
  backdrop: SagaBackdrop
}

// A saga's backdrop was picked: the saga takes the answer, and the library's sagas, which its page and its deck read, are read again.
export const afterSagaBackdrop = ({
  queryClient,
  libraryId,
  sagaId,
  backdrop,
}: AfterSagaBackdropProps): Promise<unknown> => {
  const withBackdrop = (saga: Saga): Saga => (saga.tmdbId === sagaId ? { ...saga, backdrop } : saga)
  queryClient.setQueryData<Saga[]>(queryKeys.sagas(libraryId), (sagas) =>
    sagas === undefined ? sagas : sagas.map(withBackdrop),
  )
  return refetch({ queryClient, filters: [{ queryKey: queryKeys.sagas(libraryId) }] })
}

type AfterWatchingProps = {
  queryClient: QueryClient
  libraryId: number
}

/**
 * The player closed: resume lines and watched marks on the library's
 * listings, In progress and the history, all under the library, home's show
 * where it stopped, the item pages and favourites, which show the same, and
 * the binge list, which a show leaves for the history with its last episode.
 */
export const afterWatching = ({ queryClient, libraryId }: AfterWatchingProps): Promise<unknown> =>
  refetch({
    queryClient,
    filters: [
      { queryKey: queryKeys.library(libraryId) },
      { queryKey: queryKeys.home },
      { queryKey: queryKeys.items },
      { queryKey: queryKeys.favourites },
      { queryKey: queryKeys.bingeState },
    ],
  })

// What of an item an editor changes: its pictures or its metadata.
export const EDITED_PARTS = { images: 'images', metadata: 'metadata' } as const

type AfterItemEditedProps = {
  queryClient: QueryClient
  updated: ItemDetails
  part: (typeof EDITED_PARTS)[keyof typeof EDITED_PARTS]
}

// An item's pictures or metadata were edited: its page takes the answer, its editor, its show's page and the listings read again.
export const afterItemEdited = ({
  queryClient,
  updated,
  part,
}: AfterItemEditedProps): Promise<unknown> => {
  queryClient.setQueryData(queryKeys.item(updated.id), updated)
  return refetch({
    queryClient,
    filters: [
      {
        queryKey:
          part === EDITED_PARTS.images
            ? queryKeys.itemImages(updated.id)
            : queryKeys.itemMetadata(updated.id),
      },
      { queryKey: queryKeys.libraries },
      { queryKey: queryKeys.home },
      // A season's poster shows on its card on the show's page too.
      ...(updated.show == null ? [] : [{ queryKey: queryKeys.item(updated.show.id) }]),
    ],
  })
}

type AfterLibraryEventProps = {
  queryClient: QueryClient
  libraryId: number
}

// The server says a library's folders changed: it, its count, and whatever its videos show on.
export const afterLibraryEvent = ({
  queryClient,
  libraryId,
}: AfterLibraryEventProps): Promise<unknown> =>
  refetch({
    queryClient,
    filters: [
      { queryKey: queryKeys.library(libraryId) },
      { queryKey: queryKeys.libraries, exact: true },
      { queryKey: queryKeys.favourites },
      { queryKey: queryKeys.items },
      { queryKey: queryKeys.music },
      { queryKey: queryKeys.home },
    ],
  })

type AfterSplitProps = {
  queryClient: QueryClient
  libraryId: number
}

/**
 * A movie's files were split onto cards of their own or put back on one:
 * everything the library shows, its listings counting and titling its
 * cards, home's shelves, and the item pages, which list a card's files.
 * The duplicates already hold the answer, so theirs reads back the same.
 */
export const afterSplit = ({ queryClient, libraryId }: AfterSplitProps): Promise<unknown> =>
  refetch({
    queryClient,
    filters: [
      { queryKey: queryKeys.library(libraryId) },
      { queryKey: queryKeys.home },
      { queryKey: queryKeys.items },
    ],
  })

// The event stream was down a while: anything may have changed.
export const afterReconnect = (queryClient: QueryClient): Promise<unknown> =>
  refetch({
    queryClient,
    filters: [
      { queryKey: queryKeys.libraries },
      { queryKey: queryKeys.favourites },
      { queryKey: queryKeys.items },
      { queryKey: queryKeys.home },
    ],
  })

type AfterMatchingPassProps = {
  queryClient: QueryClient
  libraryId: number
}

// A matching pass finished: the library's count of files not matched changed, and home's shows with it.
export const afterMatchingPass = ({
  queryClient,
  libraryId,
}: AfterMatchingPassProps): Promise<unknown> =>
  refetch({
    queryClient,
    filters: [
      { queryKey: queryKeys.library(libraryId), exact: true },
      { queryKey: queryKeys.libraries, exact: true },
      { queryKey: queryKeys.home },
    ],
  })

type AfterAiLookupsProps = {
  queryClient: QueryClient
  libraryId: number
}

/**
 * The AI lookups ended: what the library's Not matched tab lists and
 * suggests, its other listings and its count, which a sure pick changes, and
 * home's shows.
 */
export const afterAiLookups = ({ queryClient, libraryId }: AfterAiLookupsProps): Promise<unknown> =>
  refetch({
    queryClient,
    filters: [
      { queryKey: queryKeys.library(libraryId) },
      { queryKey: queryKeys.libraries, exact: true },
      { queryKey: queryKeys.home },
    ],
  })

type AfterAlbumMatchProps = {
  queryClient: QueryClient
  libraryId: number
}

// An album was pointed at a release, or at none: its page, its library's albums and artists, and every artist's page read again.
export const afterAlbumMatch = ({
  queryClient,
  libraryId,
}: AfterAlbumMatchProps): Promise<unknown> =>
  refetch({
    queryClient,
    filters: [{ queryKey: queryKeys.music }, { queryKey: queryKeys.library(libraryId) }],
  })

// An album or artist was marked or unmarked as a favourite: the favourites, and the album and artist pages.
export const afterMusicFavourites = (queryClient: QueryClient): Promise<unknown> =>
  refetch({
    queryClient,
    filters: [{ queryKey: queryKeys.favourites }, { queryKey: queryKeys.music }],
  })

// A playlist was made, renamed, filled, put in a new order or deleted: the list and every playlist's page.
export const afterPlaylists = (queryClient: QueryClient): Promise<unknown> =>
  refetch({ queryClient, filters: [{ queryKey: queryKeys.playlists }] })
