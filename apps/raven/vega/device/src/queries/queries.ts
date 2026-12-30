import {
  type TitleRequestAsk,
  type UpcomingShelf,
  type VideoFrames,
  type WatchTarget,
  isApprovedOwner,
} from '@raven/core'
import { bingeStateQuery, heldTitlesOptions, ravenQueriesFor } from '@raven/ui/queries'
import {
  queryOptions,
  useInfiniteQuery,
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'

import { useIsAppActive } from '@/server/appActive'
import { api } from '@/server/server'

// How long Requests keeps its answers before asking again: the requests move as downloads do.
export const REQUESTS_REFETCH_MS = 30_000

// How long an announced title's details and the shelves stay fresh: TMDB changes them seldom.
const UPCOMING_STALE_MS = 10 * 60_000

// Every read's key and options, shared with the other Ravens; the TV adds only its own timings.
export const queries = ravenQueriesFor(api)

export const useHome = () => useQuery(queries.homeQuery)

export const useLibraries = () => useQuery(queries.librariesQuery)

// What a search of every library finds by title; a blank one asks for nothing.
export const useHomeSearch = (query: string) => useQuery(queries.homeSearchQuery(query))

// Whom the same search finds by name, with the titles they act in, direct or produce.
export const usePeopleSearch = (query: string) => useQuery(queries.peopleSearchQuery(query))

export const usePerson = (id: number) => useQuery(queries.personQuery(id))

export const useItem = (id: number) => useQuery(queries.itemQuery(id))

// Giving a title the viewer's own mark from 0 to 100, or taking it back with null: its page shows the answer.
export const useSetItemRating = (id: number) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (rating: number | null) => api.setItemRating({ id, rating }),
    onSuccess: (details) => queryClient.setQueryData(queries.itemQuery(id).queryKey, details),
  })
}

type SetWatchedProps = { watched: boolean; target: WatchTarget }

/**
 * Marking a title watched or unwatched: every file under a show or a season, or the one file a
 * film's or an episode's page plays. The server answers nothing, so every answer is read again,
 * as it is when the player closes.
 */
export const useSetWatched = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ watched, target }: SetWatchedProps) =>
      api.setWatched({ watched, targets: [target] }),
    onSuccess: () => queryClient.invalidateQueries(),
  })
}

// Making a show or a season a favourite, or taking that back: its page shows the answer.
export const useSetItemFavourite = (id: number) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (favourite: boolean) => api.setItemFavourite({ id, favourite }),
    onSuccess: (details) => queryClient.setQueryData(queries.itemQuery(id).queryKey, details),
  })
}

// Making a film's or an episode's file a favourite, or taking that back; its title's page is read again.
export const useSetMediaFavourite = (id: number) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (favourite: boolean) => api.setFavourite({ id, favourite }),
    onSuccess: () => queryClient.invalidateQueries(),
  })
}

// Who the binge list belongs to: the signed-in account, or this word before `GET /api/me` answers.
const NO_ACCOUNT = 'signed-out'

// The account's binge query, keyed by the account as on the other Ravens.
const useBingeQuery = () =>
  bingeStateQuery({ account: useMe().data?.id ?? NO_ACCOUNT, readBinge: () => api.getBinge() })

// The shows the account is binging, which a show's page reads for its Binging mark.
export const useBinge = () => useQuery(useBingeQuery())

// Starting or stopping a show's binge: the server answers the account's list, which the page then shows.
export const useSetBinge = (id: number) => {
  const queryClient = useQueryClient()
  const { queryKey } = useBingeQuery()
  return useMutation({
    mutationFn: (binge: boolean) => api.setBinge({ id, binge }),
    onSuccess: (state) => queryClient.setQueryData(queryKey, state),
  })
}

// A video's frames as the film strip draws them: which are ready, and where each one's picture is.
export type Film = { frames: VideoFrames; urlOf: (index: number) => string }

/**
 * A video's small frames for a held key's film strip, which asking has the server make; null for
 * no video, and until some are ready.
 */
export const useFilm = (id: number | null): Film | null => {
  const frames = useQuery(queries.videoFramesQuery(id)).data
  if (id === null || frames === undefined || frames.step === null) return null
  return {
    frames,
    urlOf: (index) => api.videoFrameUrl({ id, version: frames.version, index }),
  }
}

export const usePlaybackSettings = () => useQuery(queries.playbackSettingsQuery)

// Who is watching, as `GET /api/me` says; a server that answers none leaves it unread.
export const useMe = () => useQuery(queries.meQuery)

// Whether the viewer is the approved owner, who has All requests: the server stays the authority on each call.
export const useIsOwner = (): boolean => isApprovedOwner(useMe().data)

// Whether who is streaming may be asked: the owner alone may know, and only while Raven is the app on the TV.
const useCanAskStreams = (): boolean => {
  const isOwner = useIsOwner()
  const isActive = useIsAppActive()
  return isOwner && isActive
}

// How many people are streaming, for Home; a member's Raven never asks, and reads none.
export const usePeopleStreaming = (): number => {
  const isOwner = useIsOwner()
  const people = useQuery({ ...queries.streamingPeopleQuery, enabled: useCanAskStreams() })
  return isOwner ? (people.data ?? 0) : 0
}

// Everything the server is sending now, for the Streams screen.
export const useLiveStreams = () =>
  useQuery({ ...queries.liveStreamsQuery, enabled: useCanAskStreams() })

// Stopping a stream or a download: the list is read again whatever came of it.
export const useStopStream = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.stopStream(id),
    onSettled: () => queryClient.invalidateQueries({ queryKey: queries.liveStreamsQuery.queryKey }),
  })
}

// The members' accounts, which only the owner reads, to name each request's account by its email.
export const useMembers = () => useQuery(queries.membersQuery(useMe().data?.id ?? null))

export const useUpcoming = () =>
  useQuery({ ...queries.upcomingQuery, staleTime: UPCOMING_STALE_MS })

// One of Discover's shelves whole, a page at a time.
export const useUpcomingShelf = (shelf: UpcomingShelf) =>
  useInfiniteQuery({ ...queries.upcomingShelfQuery(shelf), staleTime: UPCOMING_STALE_MS })

export const useRequests = () => useQuery(queries.requestsQuery)

// Every account's requests, which only the owner reads: on All requests, and to name who asked for a title.
export const useEveryonesRequests = () => useQuery(queries.everyonesRequestsQuery)

// What a search of every movie and show finds; a blank one asks for nothing.
export const useUpcomingSearch = (query: string) =>
  useQuery({ ...queries.upcomingSearchQuery(query), staleTime: UPCOMING_STALE_MS })

// A title's own details from TMDB, which its page and a request's poster read.
export const upcomingDetailsQuery = (ask: TitleRequestAsk) => ({
  ...queries.upcomingDetailsQuery(ask),
  staleTime: UPCOMING_STALE_MS,
})

// Whether the title's Sonarr or Radarr holds it already, read once; the title's own page reads it again as the requests do.
export const requestHoldingQuery = (ask: TitleRequestAsk) =>
  queryOptions({ ...queries.requestHoldingQuery(ask), refetchInterval: false })

// Which of the titles shown a downloader holds, so one it took on wears the requested check too.
export const useHeldTitles = (titles: readonly TitleRequestAsk[]) =>
  useQueries(heldTitlesOptions({ queries, titles }))
