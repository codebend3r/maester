import { type TitleRequestAsk, isApprovedOwner } from '@raven/core'
import {
  keepPreviousData,
  queryOptions,
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'

import { QUERY_KEYS } from '@/queries/queryKeys'
import { api } from '@/server/server'

// How long Requests keeps its answers before asking again: the requests move as downloads do.
export const REQUESTS_REFETCH_MS = 30_000

// How long an announced title's details and the shelves stay fresh: TMDB changes them seldom.
const UPCOMING_STALE_MS = 10 * 60_000

export const useHome = () => useQuery({ queryKey: QUERY_KEYS.home, queryFn: () => api.getHome() })

export const useLibraries = () =>
  useQuery({ queryKey: QUERY_KEYS.libraries, queryFn: () => api.listLibraries() })

export const useItem = (id: number) =>
  useQuery({ queryKey: QUERY_KEYS.item(id), queryFn: () => api.getItem(id) })

// Giving a title the viewer's own mark from 0 to 100, or taking it back with null: its page shows the answer.
export const useSetItemRating = (id: number) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (rating: number | null) => api.setItemRating({ id, rating }),
    onSuccess: (details) => queryClient.setQueryData(QUERY_KEYS.item(id), details),
  })
}

export const usePlaybackSettings = () =>
  useQuery({ queryKey: QUERY_KEYS.playbackSettings, queryFn: () => api.getPlaybackSettings() })

// Who is watching, as `GET /api/me` says; a server that answers none leaves it unread.
export const useMe = () =>
  useQuery({ queryKey: QUERY_KEYS.me, queryFn: () => api.getMe(), retry: false })

// Whether the viewer is the approved owner, who has All requests: the server stays the authority on each call.
export const useIsOwner = (): boolean => isApprovedOwner(useMe().data)

// The members' accounts, which only the owner reads, to name each request's account by its email.
export const useMembers = () =>
  useQuery({ queryKey: QUERY_KEYS.members, queryFn: () => api.listMembers() })

export const useUpcoming = () =>
  useQuery({
    queryKey: QUERY_KEYS.upcoming,
    queryFn: () => api.getUpcoming(),
    staleTime: UPCOMING_STALE_MS,
  })

export const useRequests = () =>
  useQuery({
    queryKey: QUERY_KEYS.requests,
    queryFn: () => api.listRequests(),
    refetchInterval: REQUESTS_REFETCH_MS,
  })

// Every account's requests, which only the owner reads: on All requests, and to name who asked for a title.
export const useEveryonesRequests = () =>
  useQuery({
    queryKey: QUERY_KEYS.everyonesRequests,
    queryFn: () => api.listEveryonesRequests(),
    refetchInterval: REQUESTS_REFETCH_MS,
  })

// What a search of every movie and show finds; a blank one asks for nothing.
export const useUpcomingSearch = (query: string) =>
  useQuery({
    queryKey: QUERY_KEYS.upcomingSearch(query),
    queryFn: query === '' ? skipToken : () => api.searchUpcoming(query),
    placeholderData: keepPreviousData,
    staleTime: UPCOMING_STALE_MS,
  })

// A title's own details from TMDB, which its page and a request's poster read.
export const upcomingDetailsQuery = (ask: TitleRequestAsk) =>
  queryOptions({
    queryKey: QUERY_KEYS.upcomingDetails(ask),
    queryFn: () => api.getUpcomingDetails(ask),
    staleTime: UPCOMING_STALE_MS,
  })

// Whether the title's Sonarr or Radarr holds it already, read once; the title's own page reads it again as the requests do.
export const requestHoldingQuery = (ask: TitleRequestAsk) =>
  queryOptions({
    queryKey: QUERY_KEYS.requestHolding(ask),
    queryFn: () => api.getRequestHolding(ask),
  })
