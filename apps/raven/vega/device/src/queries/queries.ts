import { type TitleRequestAsk, isApprovedOwner } from '@raven/core'
import { ravenQueriesFor } from '@raven/ui/queries'
import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { api } from '@/server/server'

// How long Requests keeps its answers before asking again: the requests move as downloads do.
export const REQUESTS_REFETCH_MS = 30_000

// How long an announced title's details and the shelves stay fresh: TMDB changes them seldom.
const UPCOMING_STALE_MS = 10 * 60_000

// Every read's key and options, shared with the other Ravens; the TV adds only its own timings.
export const queries = ravenQueriesFor(api)

export const useHome = () => useQuery(queries.homeQuery)

export const useLibraries = () => useQuery(queries.librariesQuery)

export const useItem = (id: number) => useQuery(queries.itemQuery(id))

// Giving a title the viewer's own mark from 0 to 100, or taking it back with null: its page shows the answer.
export const useSetItemRating = (id: number) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (rating: number | null) => api.setItemRating({ id, rating }),
    onSuccess: (details) => queryClient.setQueryData(queries.itemQuery(id).queryKey, details),
  })
}

export const usePlaybackSettings = () => useQuery(queries.playbackSettingsQuery)

// Who is watching, as `GET /api/me` says; a server that answers none leaves it unread.
export const useMe = () => useQuery(queries.meQuery)

// Whether the viewer is the approved owner, who has All requests: the server stays the authority on each call.
export const useIsOwner = (): boolean => isApprovedOwner(useMe().data)

// The members' accounts, which only the owner reads, to name each request's account by its email.
export const useMembers = () => useQuery(queries.membersQuery(useMe().data?.id ?? null))

export const useUpcoming = () =>
  useQuery({ ...queries.upcomingQuery, staleTime: UPCOMING_STALE_MS })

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
