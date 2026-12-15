import { describe, expect, it } from 'bun:test'

import {
  ITEM_TYPES,
  type MemberRequest,
  REQUEST_STATUSES,
  REQUESTS_COPY,
  type TitleRequest,
  type TitleRequests,
  type Upcoming,
  type UpcomingDetails,
  accountNamesOf,
  requestDayOf,
  requestKeyOf,
} from '@raven/core'

import { SCREEN_KINDS } from '@/navigation/screens'
import {
  everyoneRowsOf,
  requestCardOf,
  searchShelvesOf,
  upcomingShelvesOf,
} from '@/requests/requestModels'

const DUNE = {
  type: ITEM_TYPES.movie,
  tmdbId: '693134',
  title: 'Dune: Part Three',
  released: '2026-12-18',
  poster: '/dune.jpg',
} as const

const SILO = {
  type: ITEM_TYPES.show,
  tmdbId: '125988',
  title: 'Silo',
  released: '2027-01-15',
  poster: '/silo.jpg',
} as const

const UPCOMING: Upcoming = { movies: [DUNE], shows: [], documentaries: [SILO], anime: [] }

const REQUESTED_AT = '2026-11-20T15:00:00.000Z'

const requestOf = (request: Partial<TitleRequest>): TitleRequest => ({
  type: DUNE.type,
  tmdbId: DUNE.tmdbId,
  title: DUNE.title,
  status: REQUEST_STATUSES.searching,
  requestedAt: REQUESTED_AT,
  isMine: true,
  isHeld: false,
  libraryItemId: null,
  ...request,
})

const listOf = (list: Partial<TitleRequests>): TitleRequests => ({
  requests: [],
  budget: { limit: 5, left: 3, nextAt: null, isUnlimited: false },
  kinds: { movie: true, show: true },
  ...list,
})

const DETAILS: UpcomingDetails = {
  ...DUNE,
  backdrop: null,
  summary: null,
  tagline: null,
  genres: [],
  runtime: null,
  credits: [],
  metacritic: null,
}

describe('upcomingShelvesOf', () => {
  it("shelves what is announced under the web's headings, leaving an empty shelf out, each card opening its title", () => {
    const shelves = upcomingShelvesOf({ upcoming: UPCOMING, list: undefined, held: new Set() })
    expect(shelves.map(({ title }) => title)).toEqual([
      REQUESTS_COPY.shelves.movies,
      REQUESTS_COPY.shelves.documentaries,
    ])
    expect(shelves[0]?.cards[0]).toMatchObject({
      title: DUNE.title,
      poster: DUNE.poster,
      isRequested: false,
      opens: { kind: SCREEN_KINDS.requestTitle, ask: { type: DUNE.type, tmdbId: DUNE.tmdbId } },
    })
  })

  it('checks a title requested through Raven, and one its downloader holds', () => {
    const [movies, documentaries] = upcomingShelvesOf({
      upcoming: UPCOMING,
      list: listOf({ requests: [requestOf({})] }),
      held: new Set([requestKeyOf(SILO)]),
    })
    expect(movies?.cards[0]?.isRequested).toBe(true)
    expect(movies?.cards[0]?.line).toContain(REQUESTS_COPY.statuses.searching.label)
    expect(documentaries?.cards[0]?.isRequested).toBe(true)
    expect(documentaries?.cards[0]?.line).toContain(REQUESTS_COPY.kinds.show)
  })
})

describe('searchShelvesOf', () => {
  it('lays what a search found out as one run naming each kind, and none for nothing found', () => {
    const [run] = searchShelvesOf({ found: [DUNE, SILO], list: undefined, held: new Set() })
    expect(run?.title).toBeNull()
    expect(run?.cards.map((card) => card.line)).toEqual([
      expect.stringContaining(REQUESTS_COPY.kinds.movie),
      expect.stringContaining(REQUESTS_COPY.kinds.show),
    ])
    expect(searchShelvesOf({ found: [], list: undefined, held: new Set() })).toEqual([])
  })
})

describe('requestCardOf', () => {
  it('says the day it was asked for, with its poster from its details, and opens its own page', () => {
    const card = requestCardOf({ request: requestOf({}), details: DETAILS })
    expect(card).toMatchObject({
      poster: DUNE.poster,
      opens: { kind: SCREEN_KINDS.requestTitle, ask: { type: DUNE.type, tmdbId: DUNE.tmdbId } },
    })
    expect(card.line).toContain(REQUESTS_COPY.requests.requestedOn(requestDayOf(REQUESTED_AT)))
  })

  it('opens a request a library holds on its item there, and has no poster while its details are read', () => {
    const added = requestOf({ status: REQUEST_STATUSES.downloaded, libraryItemId: 42 })
    expect(requestCardOf({ request: added, details: undefined })).toMatchObject({
      poster: null,
      line: expect.stringContaining(REQUESTS_COPY.requests.inLibrary),
      opens: { kind: SCREEN_KINDS.item, itemId: 42 },
    })
  })
})

describe('everyoneRowsOf', () => {
  const ACCOUNT = '6f1c4a2e-1b8d-4c3a-9f0e-2d7b5a1c9e44'
  const asked: MemberRequest = { ...requestOf({}), requestedBy: ACCOUNT }

  it("names each request's account by its email and opens the title's own page", () => {
    const [row] = everyoneRowsOf({
      requests: [asked],
      names: accountNamesOf([{ id: ACCOUNT, email: 'cj@example.com' }]),
    })
    expect(row?.line).toContain('cj@example.com')
    expect(row?.opens).toEqual({
      kind: SCREEN_KINDS.requestTitle,
      ask: { type: DUNE.type, tmdbId: DUNE.tmdbId },
    })
  })
})
