import { describe, expect, it } from 'bun:test'

import {
  DATE_FORMATS,
  ITEM_TYPES,
  type MemberRequest,
  RATING_KINDS,
  RATING_SOURCES,
  REQUEST_STATUSES,
  REQUESTS_COPY,
  STANDING_TONES,
  type TitleRequest,
  type TitleRequests,
  type Upcoming,
  type UpcomingDetails,
  type UpcomingTitle,
  UPCOMING_SHELVES,
  accountNamesOf,
  requestKeyOf,
} from '@raven/core'

import { SCREEN_KINDS } from '@/navigation/screens'
import {
  everyoneRowsOf,
  requestCardOf,
  requestRowOf,
  searchShelvesOf,
  upcomingShelvesOf,
} from '@/requests/requestModels'

const DUNE = {
  type: ITEM_TYPES.movie,
  tmdbId: '693134',
  title: 'Dune: Part Three',
  released: '2026-12-18',
  poster: '/dune.jpg',
  ratings: [],
} as const satisfies UpcomingTitle

const SILO = {
  type: ITEM_TYPES.show,
  tmdbId: '125988',
  title: 'Silo',
  released: '2027-01-15',
  poster: '/silo.jpg',
  ratings: [],
} as const satisfies UpcomingTitle

// Out already, with a Metascore that an older server sends on its own and a newer one among its ratings.
const HARBOR = {
  type: ITEM_TYPES.movie,
  tmdbId: '9104',
  title: 'Harbor',
  released: '2026-11-20',
  poster: '/harbor.jpg',
  metacritic: 81,
  ratings: [
    { source: RATING_SOURCES.metacritic, kind: RATING_KINDS.critic, value: 8.1, votes: null },
    { source: RATING_SOURCES.tmdb, kind: RATING_KINDS.audience, value: 7.6, votes: 240 },
  ],
} satisfies UpcomingTitle

const UPCOMING: Upcoming = { movies: [DUNE], shows: [], documentaries: [SILO], anime: [] }

const REQUESTED_AT = '2026-11-20T15:00:00.000Z'

const dateFormat = DATE_FORMATS.dayFirst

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
    expect(shelves.map(({ title, shelf }) => [title, shelf])).toEqual([
      [REQUESTS_COPY.shelves.movies, UPCOMING_SHELVES.movies],
      [REQUESTS_COPY.shelves.documentaries, UPCOMING_SHELVES.documentaries],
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
    expect(movies?.cards[0]).toMatchObject({
      notes: null,
      standing: { label: REQUESTS_COPY.statuses.searching.label, tone: STANDING_TONES.quiet },
    })
    expect(documentaries?.cards[0]?.isRequested).toBe(true)
    expect(documentaries?.cards[0]).toMatchObject({
      notes: REQUESTS_COPY.kinds.show,
      standing: null,
    })
  })
})

describe("a title's day and scores", () => {
  const cardOf = (title: UpcomingTitle) =>
    upcomingShelvesOf({
      upcoming: { movies: [title], shows: [], documentaries: [], anime: [] },
      list: undefined,
      held: new Set(),
    })[0]?.cards[0]

  it('stand apart from its notes and its standing, which say neither', () => {
    expect(cardOf(HARBOR)).toMatchObject({
      released: HARBOR.released,
      isReleaseReading: false,
      ratings: HARBOR.ratings,
      notes: null,
      standing: null,
    })
  })

  it("read an older server's lone Metascore as a score too", () => {
    expect(cardOf({ ...HARBOR, ratings: [] })?.ratings).toMatchObject([
      { source: RATING_SOURCES.metacritic, value: 8.1 },
    ])
  })
})

describe('searchShelvesOf', () => {
  it('lays what a search found out as one run naming each kind, and none for nothing found', () => {
    const [run] = searchShelvesOf({
      found: [
        { ...DUNE, libraryItemId: null },
        { ...SILO, libraryItemId: 40 },
      ],
      list: undefined,
      held: new Set(),
    })
    expect(run?.title).toBeNull()
    expect(run?.shelf).toBeNull()
    expect(run?.cards.map((card) => card.notes)).toEqual([
      REQUESTS_COPY.kinds.movie,
      REQUESTS_COPY.kinds.show,
    ])
    expect(run?.cards.map((card) => card.standing?.label)).toEqual([
      undefined,
      REQUESTS_COPY.requests.inLibrary,
    ])
    expect(searchShelvesOf({ found: [], list: undefined, held: new Set() })).toEqual([])
  })
})

describe('requestCardOf', () => {
  it('says the day it was asked for, with its poster from its details, and opens its own page', () => {
    const card = requestCardOf({ request: requestOf({}), dateFormat, details: DETAILS })
    expect(card).toMatchObject({
      poster: DUNE.poster,
      opens: { kind: SCREEN_KINDS.requestTitle, ask: { type: DUNE.type, tmdbId: DUNE.tmdbId } },
    })
    expect(card.notes).toContain(REQUESTS_COPY.requests.requestedOn('20 Nov 2026'))
    expect(card.notes).not.toContain(REQUESTS_COPY.statuses.searching.label)
  })

  it('has the day and the scores of its details, saying the day is still read until they are', () => {
    const details: UpcomingDetails = { ...DETAILS, ...HARBOR }
    expect(requestCardOf({ request: requestOf({}), dateFormat, details })).toMatchObject({
      released: HARBOR.released,
      isReleaseReading: false,
      ratings: HARBOR.ratings,
    })
    expect(requestCardOf({ request: requestOf({}), dateFormat, details: undefined })).toMatchObject(
      {
        released: null,
        isReleaseReading: true,
        ratings: [],
      },
    )
  })

  it('opens a request a library holds on its item there, and has no poster while its details are read', () => {
    const added = requestOf({ status: REQUEST_STATUSES.downloaded, libraryItemId: 42 })
    expect(requestCardOf({ request: added, dateFormat, details: undefined })).toMatchObject({
      poster: null,
      standing: { label: REQUESTS_COPY.requests.inLibrary, tone: STANDING_TONES.good },
      opens: { kind: SCREEN_KINDS.item, itemId: 42 },
    })
  })
})

describe('requestRowOf', () => {
  it("says a request's kind, its day as the account writes it and where it stands", () => {
    const request = requestOf({})
    expect(requestRowOf({ request, dateFormat: DATE_FORMATS.monthFirst })).toMatchObject({
      label: DUNE.title,
      hint: expect.stringContaining('Nov 20, 2026'),
      value: requestCardOf({ request, dateFormat, details: undefined }).standing?.label,
      opens: { kind: SCREEN_KINDS.requestTitle },
    })
  })
})

describe("a request's standing", () => {
  it('is said with the tone that colours its dot, the same on Discover and My requests', () => {
    const tonesOf = (request: TitleRequest) => [
      upcomingShelvesOf({
        upcoming: UPCOMING,
        list: listOf({ requests: [request] }),
        held: new Set(),
      })[0]?.cards[0]?.standing,
      requestCardOf({ request, dateFormat, details: undefined }).standing,
    ]
    const notFound = requestOf({ status: REQUEST_STATUSES.notDownloadable })
    const waiting = {
      label: REQUESTS_COPY.statuses.notDownloadable.label,
      tone: STANDING_TONES.waiting,
    }
    expect(tonesOf(notFound)).toEqual([waiting, waiting])
    const downloading = {
      label: REQUESTS_COPY.statuses.downloading.label,
      tone: STANDING_TONES.good,
    }
    expect(tonesOf(requestOf({ status: REQUEST_STATUSES.downloading }))).toEqual([
      downloading,
      downloading,
    ])
    const unreleased = requestOf({
      status: REQUEST_STATUSES.notDownloadable,
      isAwaitingRelease: true,
    })
    const awaiting = {
      label: REQUESTS_COPY.statuses.awaitingRelease.label,
      tone: STANDING_TONES.quiet,
    }
    expect(tonesOf(unreleased)).toEqual([awaiting, awaiting])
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
