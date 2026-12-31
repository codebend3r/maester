import { describe, expect, it } from 'bun:test'
import {
  ITEM_TYPES,
  MEMBER_STATUSES,
  type MemberRequest,
  RATING_KINDS,
  RATING_SOURCES,
  type Rating,
  REQUEST_STATUSES,
  type TitleHolding,
  type TitleRequest,
  type TitleRequests,
  UPCOMING_KINDS,
  type UpcomingDetails,
  type UpcomingTitle,
  isUpcoming,
} from '@/contract'
import { decoded } from '@/schema'
import { formatAirDate } from '@/itemFacts'
import { RELEASE_STATES, REQUESTS_COPY, REQUESTS_PAGES } from '@/requestsCopy'
import {
  accountNamesOf,
  everyoneLineOf,
  isApprovedOwner,
  kindOf,
  pagesFor,
  requestControlOf,
  requestDayOf,
  requesterOf,
  requestsOn,
  releaseOf,
  requestNotesOf,
  requestStandingLabelOf,
  titleNotesOf,
  upcomingNotesOf,
  upcomingRatingsOf,
  upcomingTitlesOf,
} from '@/requestsPage'
import { REQUEST_STATES } from '@/titleRequests'

const DUNE: UpcomingTitle = {
  type: ITEM_TYPES.movie,
  tmdbId: '693134',
  title: 'Dune: Part Three',
  released: '2026-12-18',
  poster: '/dune.jpg',
  ratings: [],
}

const SILO: UpcomingTitle = {
  type: ITEM_TYPES.show,
  tmdbId: '125988',
  title: 'Silo',
  released: '2027-01-15',
  poster: '/silo.jpg',
  ratings: [],
}

const ACCOUNT = '6f1c4a2e-1b8d-4c3a-9f0e-2d7b5a1c9e44'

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
  genres: ['Science Fiction'],
  runtime: 165,
  kind: UPCOMING_KINDS.movie,
  credits: [],
  metacritic: null,
}

describe('pagesFor', () => {
  it('gives every account three pages, Discover first, and the owner All requests after them', () => {
    expect(pagesFor(false)).toEqual([
      REQUESTS_PAGES.discover,
      REQUESTS_PAGES.pending,
      REQUESTS_PAGES.added,
    ])
    expect(pagesFor(true).at(-1)).toBe(REQUESTS_PAGES.everyone)
  })
})

describe('upcomingTitlesOf', () => {
  it("reads every shelf top to bottom, an older server's missing anime as none", () => {
    const upcoming = decoded({
      guard: isUpcoming,
      value: { movies: [DUNE], shows: [], documentaries: [SILO], anime: [] },
    })
    expect(upcomingTitlesOf(upcoming ?? undefined)).toEqual([DUNE, SILO])
    expect(upcomingTitlesOf(undefined)).toEqual([])
  })
})

describe('upcomingRatingsOf', () => {
  const METACRITIC: Rating = {
    source: RATING_SOURCES.metacritic,
    kind: RATING_KINDS.critic,
    value: 7.8,
    votes: null,
  }
  const TMDB: Rating = {
    source: RATING_SOURCES.tmdb,
    kind: RATING_KINDS.audience,
    value: 8.1,
    votes: 40,
  }

  it('is the list the server sends, or the one Metascore of an older server', () => {
    expect(upcomingRatingsOf({ ratings: [METACRITIC, TMDB], metacritic: 78 })).toEqual([
      METACRITIC,
      TMDB,
    ])
    expect(upcomingRatingsOf({ ratings: [], metacritic: 78 })).toEqual([METACRITIC])
    expect(upcomingRatingsOf({ ratings: [], metacritic: null })).toEqual([])
    expect(upcomingRatingsOf({ ratings: [] })).toEqual([])
  })
})

describe('releaseOf', () => {
  it('says a day that has come is out, today included, and one ahead is coming', () => {
    const today = '2026-12-18'
    expect(releaseOf({ released: DUNE.released, today })).toEqual({
      state: RELEASE_STATES.out,
      day: formatAirDate(DUNE.released) ?? '',
      date: DUNE.released,
    })
    expect(releaseOf({ released: DUNE.released, today: '2026-12-17' })?.state).toBe(
      RELEASE_STATES.coming,
    )
  })

  it('has nothing for a title with no day, or one that is no day', () => {
    expect(releaseOf({ released: null, today: '2026-12-18' })).toBeNull()
    expect(releaseOf({ released: 'soon', today: '2026-12-18' })).toBeNull()
  })
})

describe("a card's notes, under the day it comes out", () => {
  it("says a title's kind only where asked, and never its scores, which have a strip", () => {
    expect(upcomingNotesOf({ title: DUNE, isKindShown: false })).toEqual([])
    expect(upcomingNotesOf({ title: { ...SILO, metacritic: 78 }, isKindShown: true })).toEqual([
      REQUESTS_COPY.kinds.show,
    ])
  })

  it("says a request's kind and the day it was asked for", () => {
    expect(requestNotesOf(requestOf({}))).toEqual([
      REQUESTS_COPY.kinds.movie,
      REQUESTS_COPY.requests.requestedOn(requestDayOf(REQUESTED_AT)),
    ])
  })
})

describe('requestsOn and requestStandingLabelOf', () => {
  const pending = requestOf({})
  const added = requestOf({ ...SILO, status: REQUEST_STATUSES.downloaded, libraryItemId: 42 })
  const list = listOf({ requests: [pending, added] })

  it('puts a request on its way on Pending and an arrived one on Requests Added', () => {
    expect(requestsOn({ page: REQUESTS_PAGES.pending, list })).toEqual([pending])
    expect(requestsOn({ page: REQUESTS_PAGES.added, list })).toEqual([added])
    expect(requestsOn({ page: REQUESTS_PAGES.added, list: undefined })).toEqual([])
  })

  it('says how far a request got, and that a title in a library is there', () => {
    expect(requestStandingLabelOf(pending)).toBe(REQUESTS_COPY.statuses.searching.label)
    expect(requestStandingLabelOf(added)).toBe(REQUESTS_COPY.requests.inLibrary)
  })
})

describe('kindOf and titleNotesOf', () => {
  it("names a title's kind as the server words it, else its type alone", () => {
    expect(kindOf(DETAILS)).toBe(REQUESTS_COPY.upcomingKinds.movie)
    expect(kindOf({ type: ITEM_TYPES.show })).toBe(REQUESTS_COPY.kinds.show)
  })

  it("lists a title's facts but its day and its scores, which a page sets apart", () => {
    const facts = [REQUESTS_COPY.upcomingKinds.movie, REQUESTS_COPY.minutes(165), 'Science Fiction']
    expect(titleNotesOf(DETAILS)).toEqual(facts)
    expect(titleNotesOf({ ...DETAILS, metacritic: 81 })).toEqual(facts)
  })
})

describe('everyoneLineOf', () => {
  const asked: MemberRequest = { ...requestOf({}), requestedBy: ACCOUNT }
  const held: MemberRequest = { ...requestOf({ ...SILO, isMine: false }), requestedBy: null }

  it("names each request's account by its email, else its id, a held title by its downloader, and this server's one account", () => {
    const names = accountNamesOf([{ id: ACCOUNT, email: 'cj@example.com' }])
    expect(everyoneLineOf({ request: asked, names })).toContain('cj@example.com')
    expect(everyoneLineOf({ request: held, names })).toContain(
      REQUESTS_COPY.everyone.downloaders.show,
    )
    expect(everyoneLineOf({ request: asked, names: new Map() })).toContain(ACCOUNT)
    expect(
      everyoneLineOf({ request: { ...asked, requestedBy: 'local' }, names: new Map() }),
    ).toContain(REQUESTS_COPY.everyone.thisServer)
  })
})

describe('requesterOf', () => {
  const ask = { type: DUNE.type, tmdbId: DUNE.tmdbId }
  const reads = { ownEmail: 'me@example.com', everyone: undefined, names: new Map() }

  it("names the viewer's own request by their email, and the downloader's holding", () => {
    expect(requesterOf({ ask, request: requestOf({}), ...reads })).toBe('me@example.com')
    expect(requesterOf({ ask, request: null, ...reads })).toBe('Radarr')
  })

  it("names another account's request for the owner, and says someone to anyone else", () => {
    const theirs = requestOf({ isMine: false })
    expect(requesterOf({ ask, request: theirs, ...reads })).toBe(REQUESTS_COPY.request.someone)
    expect(
      requesterOf({
        ask,
        request: theirs,
        ...reads,
        everyone: [{ ...theirs, requestedBy: ACCOUNT }],
        names: accountNamesOf([{ id: ACCOUNT, email: 'ada@example.com' }]),
      }),
    ).toBe('ada@example.com')
  })
})

describe('requestControlOf', () => {
  const NOT_HELD: TitleHolding = { status: null, libraryItemId: null }
  const ask = { type: DUNE.type, tmdbId: DUNE.tmdbId }
  const reads = { ownEmail: 'me@example.com', everyone: undefined, names: new Map() }
  const base = { ask, holding: NOT_HELD, isReading: false, failure: null, ...reads }

  it('shows nothing while the requests or the downloader are read', () => {
    expect(requestControlOf({ ...base, list: undefined })).toEqual({
      state: REQUEST_STATES.loading,
      notes: [],
      libraryItemId: null,
    })
    expect(requestControlOf({ ...base, list: listOf({}), isReading: true }).state).toBe(
      REQUEST_STATES.loading,
    )
  })

  it('offers the button with what is left today, and says why an ask did not go through', () => {
    const control = requestControlOf({ ...base, list: listOf({}) })
    expect(control.state).toBe(REQUEST_STATES.open)
    expect(control.notes).toEqual(['3 of 5 requests left today', REQUESTS_COPY.request.explain])
    const failed = requestControlOf({ ...base, list: listOf({}), failure: 'Radarr is down' })
    expect(failed.notes.at(-1)).toBe(`${REQUESTS_COPY.request.failed} Radarr is down`)
  })

  it('says where a request stands, what that means, and who asked on which day', () => {
    const control = requestControlOf({ ...base, list: listOf({ requests: [requestOf({})] }) })
    expect(control.state).toBe(REQUEST_STATES.requested)
    expect(control.notes).toEqual([
      `${REQUESTS_COPY.statuses.searching.label}: ${REQUESTS_COPY.statuses.searching.line}`,
      REQUESTS_COPY.request.requestedByOn({
        who: 'me@example.com',
        day: requestDayOf(REQUESTED_AT),
      }),
    ])
  })

  it('names the downloader for a title it holds with nobody asking', () => {
    const control = requestControlOf({
      ...base,
      list: listOf({}),
      holding: { status: REQUEST_STATUSES.downloading, libraryItemId: null },
    })
    expect(control.notes[1]).toBe(REQUESTS_COPY.request.requestedBy('Radarr'))
  })

  it('names the item to open in place of the button once a library holds the title', () => {
    const holding = { status: REQUEST_STATUSES.downloaded, libraryItemId: 40 }
    const held = { state: REQUEST_STATES.inLibrary, notes: [], libraryItemId: 40 }
    expect(requestControlOf({ ...base, list: listOf({}), holding })).toEqual(held)
    expect(
      requestControlOf({ ...base, list: listOf({ requests: [requestOf({})] }), holding }),
    ).toEqual(held)
  })

  it('says requests of the kind are off, and when a spent budget comes back', () => {
    expect(
      requestControlOf({ ...base, list: listOf({ kinds: { movie: false, show: true } }) }),
    ).toEqual({
      state: REQUEST_STATES.off,
      notes: [REQUESTS_COPY.request.off.movie],
      libraryItemId: null,
    })
    const spent = requestControlOf({
      ...base,
      list: listOf({ budget: { limit: 5, left: 0, nextAt: null, isUnlimited: false } }),
    })
    expect(spent).toEqual({
      state: REQUEST_STATES.spent,
      notes: [REQUESTS_COPY.request.spent(5)],
      libraryItemId: null,
    })
    const coming = requestControlOf({
      ...base,
      list: listOf({
        budget: { limit: 5, left: 0, nextAt: '2026-11-21T15:00:00.000Z', isUnlimited: false },
      }),
    })
    expect(coming.notes).toEqual([
      REQUESTS_COPY.request.spent(5),
      expect.stringContaining('Your next one comes back '),
    ])
  })
})

describe('isApprovedOwner', () => {
  it('is the owner once approved, and nobody else', () => {
    expect(isApprovedOwner({ isOwner: true, status: MEMBER_STATUSES.approved })).toBe(true)
    expect(isApprovedOwner({ isOwner: true, status: MEMBER_STATUSES.pending })).toBe(false)
    expect(isApprovedOwner({ isOwner: false, status: MEMBER_STATUSES.approved })).toBe(false)
    expect(isApprovedOwner(undefined)).toBe(false)
  })
})
