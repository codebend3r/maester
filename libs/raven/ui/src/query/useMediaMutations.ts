import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { type ApiClient, type MediaItem, type MediaPage, WATCH_TARGET_KINDS } from '@raven/core'
import { favouriteEdits, watchedEdits, withoutEntry } from '@/query/edits'
import { afterFavourites, afterWatched } from '@/query/invalidate'
import { useOptimisticMutation } from '@/query/optimistic'
import { KEY_PREFIXES, wholeListings } from '@/query/keys'
import { mutationKeys } from '@/query/queryClient'
import { ravenQueriesFor } from '@/query/ravenQueries'

type UseServerMediaMutationsProps = { api: ApiClient; media: MediaItem }

/**
 * Marking a favourite or a watched mark, deleting a video and fetching its
 * details again, with every cached list patched in place so the grid
 * answers at once. A favourite or a mark shows before the server even
 * answers. Behind each, everything its library shows refetches: the
 * listings and every tab, In progress, Not matched, its sagas and its
 * history among them, so no menu there is left stale. So do the favourites,
 * the item pages and home; marks in a run settle together, so every library
 * refetches after them.
 */
export const useServerMediaMutations = ({ api, media }: UseServerMediaMutationsProps) => {
  const queryClient = useQueryClient()
  const queries = useMemo(() => ravenQueriesFor(api), [api])
  const lists = wholeListings(KEY_PREFIXES.mediaLists(media.libraryId))
  const pages = { queryKey: KEY_PREFIXES.mediaPages(media.libraryId) }
  const library = { queryKey: KEY_PREFIXES.library(media.libraryId) }

  const favourite = useOptimisticMutation({
    mutationKey: mutationKeys.favourite,
    mutationFn: (isMarked: boolean) => api.setFavourite({ id: media.id, favourite: isMarked }),
    edits: (isMarked) => favouriteEdits({ queries, media, favourite: isMarked }),
    settle: () => afterFavourites(queryClient),
  })

  const watched = useOptimisticMutation({
    mutationKey: mutationKeys.watched,
    mutationFn: (isWatched: boolean) =>
      api.setWatched({
        watched: isWatched,
        targets: [{ kind: WATCH_TARGET_KINDS.media, id: media.id }],
      }),
    edits: (isWatched) => watchedEdits({ queries, media, watched: isWatched }),
    settle: () => afterWatched(queryClient),
  })

  const remove = useMutation({
    mutationFn: () => api.deleteMedia(media.id),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: KEY_PREFIXES.media(media.id) })
      queryClient.setQueriesData<MediaItem[]>(
        lists,
        (items) => items?.filter((item) => item.id !== media.id) ?? undefined,
      )
      queryClient.setQueriesData<MediaPage>(pages, (page) => {
        if (page === undefined) return page
        const items = page.items.filter((item) => item.id !== media.id)
        return items.length === page.items.length ? page : { total: page.total - 1, items }
      })
      queryClient.setQueryData(
        queries.favouritesQuery.queryKey,
        (entries) => entries && withoutEntry({ entries, id: media.id }),
      )
      /**
       * Every library, the counts on the libraries list with them; not waited
       * on, as the lists above already show the video gone.
       */
      Promise.all([
        queryClient.invalidateQueries({ queryKey: KEY_PREFIXES.libraries }),
        queryClient.invalidateQueries({ queryKey: KEY_PREFIXES.items }),
        queryClient.invalidateQueries({ queryKey: KEY_PREFIXES.home }),
      ]).catch(() => undefined)
    },
  })

  // A refresh can change titles, posters, credits and sagas anywhere the item shows.
  const refresh = useMutation({
    mutationFn: (itemId: number) => api.refreshItem(itemId),
    onSuccess: (details) => {
      queryClient.setQueryData(queries.itemQuery(details.id).queryKey, details)
      return Promise.all([
        queryClient.invalidateQueries(library),
        queryClient.invalidateQueries({ queryKey: KEY_PREFIXES.items }),
        queryClient.invalidateQueries({ queryKey: KEY_PREFIXES.home }),
      ])
    },
  })

  return { favourite, watched, remove, refresh }
}

type MediaMutationsForProps = { api: ApiClient }

type MediaMutationsForUseMediaMutationsProps = { media: MediaItem }

// The media-mutation hook over one server's `api`, for a host with one server.
export const mediaMutationsFor = ({ api }: MediaMutationsForProps) => ({
  useMediaMutations: ({ media }: MediaMutationsForUseMediaMutationsProps) =>
    useServerMediaMutations({ api, media }),
})
