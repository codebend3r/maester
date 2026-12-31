import {
  type ApiClient,
  ITEM_TYPES,
  REQUEST_STATUSES,
  type TitleRequests,
  type UpcomingPage,
  type UpcomingTitle,
} from '@raven/core'

import { NAS, homeApi } from '@/test/homeServer'

// How many titles the test server's movie shelf holds, and how many it hands out at a time.
export const SHELF_TITLES = { total: 27, page: 20 } as const

// The movie shelf's title at `at`, counted from 1: "Slow River 1".
export const shelfTitleAt = (at: number): UpcomingTitle => ({
  type: ITEM_TYPES.movie,
  tmdbId: String(9200 + at),
  title: `Slow River ${at}`,
  released: '2027-02-01',
  poster: `/slow-river-${at}.jpg`,
  ratings: [],
})

export const NO_REQUESTS: TitleRequests = {
  requests: [],
  budget: { limit: 5, left: 3, nextAt: null, isUnlimited: false },
  kinds: { movie: true, show: true },
}

// The requests list once someone asked for `titles`.
export const requestsFor = (titles: readonly UpcomingTitle[]): TitleRequests => ({
  ...NO_REQUESTS,
  requests: titles.map(({ type, tmdbId, title }) => ({
    type,
    tmdbId,
    title,
    status: REQUEST_STATUSES.searching,
    requestedAt: '2026-11-20T15:00:00.000Z',
    isMine: true,
    isHeld: false,
    libraryItemId: null,
  })),
})

const SHELF = Array.from({ length: SHELF_TITLES.total }, (_, at) => shelfTitleAt(at + 1))

type GetShelf = ApiClient['getUpcomingShelf']

// The movie shelf's page after `after`, as the server cuts it.
export const shelfPageAfter = (after: Parameters<GetShelf>[0]['after']): UpcomingPage => {
  const from = after === null ? 0 : Number(after)
  const to = from + SHELF_TITLES.page
  return { titles: SHELF.slice(from, to), next: to >= SHELF.length ? null : String(to) }
}

type RequestsApiProps = {
  requests: () => TitleRequests
  getUpcomingShelf: GetShelf
}

// A server with one shelf on Requests: its first titles on Discover, and the rest a page at a time.
export const requestsApi = ({ requests, getUpcomingShelf }: RequestsApiProps): ApiClient => ({
  ...homeApi(NAS),
  getUpcoming: async () => ({
    movies: SHELF.slice(0, 16),
    shows: [],
    documentaries: [],
    anime: [],
  }),
  getUpcomingShelf,
  listRequests: async () => requests(),
  getRequestHolding: async () => ({ status: null, libraryItemId: null }),
})
