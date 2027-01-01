import { describe, expect, it } from 'bun:test'

import {
  FILMOGRAPHY_DEPARTMENTS,
  CREDIT_JOBS,
  ITEM_TYPES,
  REQUESTS_COPY,
  REQUESTS_PAGES,
  REQUEST_STATUSES,
  type TitleRequest,
  type TitleRequests,
  UPCOMING_KINDS,
  UPCOMING_SHELVES,
  RATING_SOURCES,
  RELEASE_STATES,
  STANDING_TONES,
  type Upcoming,
  type UpcomingDetails,
  type UpcomingTitle,
  createApiClient,
  requestKeyOf,
  requestNotesOf,
  upcomingShelfCardsOf,
} from '@raven/core'

import { CARD_CHECKS } from '@/queries/cards'
import {
  everyoneSectionsOf,
  requestSectionsOf,
  searchSectionsOf,
  upcomingPageOf,
  upcomingSectionsOf,
  upcomingShelfSectionsOf,
} from '@/queries/upcomingCards'
import { COPPER_RATINGS } from '@/test/ratings'
import { ROUTE_TARGETS, itemTarget } from '@/routes'

const ORIGIN = 'https://raven.test'

const pictures = {
  api: createApiClient({ baseUrl: ORIGIN, fetch: async () => Promise.reject(new Error('unused')) }),
  headersFor: () => ({}),
  // Between the two titles' days, so one is out and the other still to come.
  today: '2026-12-24',
}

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

const UPCOMING: Upcoming = { movies: [DUNE], shows: [], documentaries: [SILO], anime: [] }

const requestOf = (request: Partial<TitleRequest>): TitleRequest => ({
  type: DUNE.type,
  tmdbId: DUNE.tmdbId,
  title: DUNE.title,
  status: REQUEST_STATUSES.searching,
  requestedAt: '2026-11-20T15:00:00.000Z',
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
  backdrop: '/dune-wide.jpg',
  summary: 'Paul walks the golden path.',
  tagline: 'The end begins.',
  genres: ['Science Fiction'],
  runtime: 165,
  kind: UPCOMING_KINDS.movie,
  credits: [
    {
      personId: 1,
      name: 'Denis Villeneuve',
      job: CREDIT_JOBS.director,
      role: null,
      photoVersion: null,
    },
    { personId: 2, name: 'Zendaya', job: CREDIT_JOBS.cast, role: 'Chani', photoVersion: null },
  ],
  metacritic: null,
}

describe('upcomingSectionsOf', () => {
  it('shelves what is announced under the web headings, and leaves an empty shelf out', () => {
    const sections = upcomingSectionsOf({
      upcoming: UPCOMING,
      list: undefined,
      held: new Set(),
      ...pictures,
    })
    expect(sections.map(({ title }) => title)).toEqual([
      REQUESTS_COPY.shelves.movies,
      REQUESTS_COPY.shelves.documentaries,
    ])
    const [movies] = sections
    expect(movies?.cards[0]).toMatchObject({
      title: DUNE.title,
      picture: { uri: expect.stringContaining('/api/images/poster/dune.jpg') },
      target: { kind: ROUTE_TARGETS.upcoming, title: { type: DUNE.type, tmdbId: DUNE.tmdbId } },
    })
  })

  it("leads each heading to its shelf's own page, and says so aloud", () => {
    const sections = upcomingSectionsOf({
      upcoming: UPCOMING,
      list: undefined,
      held: new Set(),
      ...pictures,
    })
    expect(sections.map(({ way }) => way)).toEqual([
      {
        target: { kind: ROUTE_TARGETS.upcomingShelf, shelf: UPCOMING_SHELVES.movies },
        label: REQUESTS_COPY.shelfPage.open(REQUESTS_COPY.shelves.movies),
        rows: 2,
      },
      {
        target: { kind: ROUTE_TARGETS.upcomingShelf, shelf: UPCOMING_SHELVES.documentaries },
        label: REQUESTS_COPY.shelfPage.open(REQUESTS_COPY.shelves.documentaries),
        rows: 1,
      },
    ])
  })

  it('says the day, the scores and where a request stands, and the kind only where both sit together', () => {
    const [movies, documentaries] = upcomingSectionsOf({
      upcoming: { ...UPCOMING, movies: [{ ...DUNE, ratings: COPPER_RATINGS }] },
      list: listOf({ requests: [requestOf({})] }),
      held: new Set(),
      ...pictures,
    })
    expect(movies?.cards[0]).toMatchObject({
      line: null,
      upcoming: {
        released: { release: { state: RELEASE_STATES.out }, isReading: false },
        ratings: COPPER_RATINGS,
        notes: [],
        standing: {
          label: REQUESTS_COPY.statuses.searching.label,
          tone: STANDING_TONES.quiet,
        },
      },
    })
    expect(documentaries?.cards[0]?.upcoming).toMatchObject({
      released: { release: { state: RELEASE_STATES.coming }, isReading: false },
      ratings: [],
      notes: [REQUESTS_COPY.kinds.show],
      standing: null,
    })
  })

  it("stands an older server's one Metascore in for the scores it does not send", () => {
    const [movies] = upcomingSectionsOf({
      upcoming: { ...UPCOMING, movies: [{ ...DUNE, metacritic: 81 }] },
      list: undefined,
      held: new Set(),
      ...pictures,
    })
    expect(movies?.cards[0]?.upcoming?.ratings).toEqual([
      expect.objectContaining({ source: RATING_SOURCES.metacritic, value: 8.1 }),
    ])
  })

  it('checks a title requested through raven, and one its downloader holds, as the web card does', () => {
    const list = listOf({ requests: [requestOf({})] })
    const [requested] = upcomingSectionsOf({
      upcoming: UPCOMING,
      list,
      held: new Set(),
      ...pictures,
    })
    expect(requested?.cards[0]?.check).toBe(CARD_CHECKS.requested)
    const [none, unasked] = upcomingSectionsOf({
      upcoming: UPCOMING,
      list: undefined,
      held: new Set([requestKeyOf(SILO)]),
      ...pictures,
    })
    expect(none?.cards[0]?.check).toBeNull()
    expect(unasked?.cards[0]?.check).toBe(CARD_CHECKS.requested)
  })
})

describe('upcomingShelfSectionsOf', () => {
  const shelf = UPCOMING_SHELVES.documentaries
  const { cards } = upcomingShelfCardsOf({
    shelf,
    pages: [{ titles: [DUNE, SILO], next: null }],
    list: listOf({ requests: [requestOf({})] }),
    isHidingRequested: false,
  })

  it('lays every title read out as one run under no heading, checking the requested and the held', () => {
    const [run, ...others] = upcomingShelfSectionsOf({
      shelf,
      cards,
      held: new Set([requestKeyOf(SILO)]),
      ...pictures,
    })
    expect(others).toEqual([])
    expect(run?.title).toBeNull()
    expect(run?.cards.map(({ title, check }) => [title, check])).toEqual([
      [DUNE.title, CARD_CHECKS.requested],
      [SILO.title, CARD_CHECKS.requested],
    ])
  })

  it('checks nothing no one asked for and no downloader holds, and is empty with no title', () => {
    const [run] = upcomingShelfSectionsOf({ shelf, cards, held: new Set(), ...pictures })
    expect(run?.cards.map(({ check }) => check)).toEqual([CARD_CHECKS.requested, null])
    expect(upcomingShelfSectionsOf({ shelf, cards: [], held: new Set(), ...pictures })).toEqual([])
  })
})

describe('searchSectionsOf', () => {
  it('lays what a search found out as one run of posters naming their kinds, and checks the requested', () => {
    const list = listOf({ requests: [requestOf({})] })
    const [run] = searchSectionsOf({
      found: [
        { ...DUNE, libraryItemId: null },
        { ...SILO, libraryItemId: 40 },
      ],
      list,
      held: new Set(),
      ...pictures,
    })
    expect(run?.title).toBeNull()
    expect(run?.cards.map((card) => [card.title, card.check])).toEqual([
      [DUNE.title, CARD_CHECKS.requested],
      [SILO.title, null],
    ])
    expect(run?.cards[1]?.upcoming?.notes).toEqual([REQUESTS_COPY.kinds.show])
    expect(run?.cards[1]?.upcoming?.standing?.label).toBe(REQUESTS_COPY.requests.inLibrary)
    expect(run?.cards[1]?.target).toEqual({
      kind: ROUTE_TARGETS.upcoming,
      title: { type: SILO.type, tmdbId: SILO.tmdbId },
    })
  })

  it('has no section when the search found nothing', () => {
    expect(searchSectionsOf({ found: [], list: undefined, held: new Set(), ...pictures })).toEqual(
      [],
    )
  })
})

describe('requestSectionsOf', () => {
  const pending = requestOf({})
  const added = requestOf({
    tmdbId: SILO.tmdbId,
    type: SILO.type,
    title: SILO.title,
    libraryItemId: 40,
  })
  const list = listOf({ requests: [pending, added] })
  const details = new Map([
    [`${DUNE.type}:${DUNE.tmdbId}`, { ...DETAILS, ratings: COPPER_RATINGS }],
  ])

  it('keeps a request on its way under Pending, with its poster, day and scores from its own details', () => {
    const [section] = requestSectionsOf({
      page: REQUESTS_PAGES.pending,
      list,
      details,
      ...pictures,
    })
    expect(section?.cards.map(({ title }) => title)).toEqual([DUNE.title])
    expect(section?.cards[0]?.picture?.uri).toContain('/api/images/poster/dune.jpg')
    expect(section?.cards[0]?.upcoming).toMatchObject({
      released: { release: { state: RELEASE_STATES.out }, isReading: false },
      ratings: COPPER_RATINGS,
      notes: requestNotesOf(pending),
      standing: { label: REQUESTS_COPY.statuses.searching.label },
    })
  })

  it('opens a request a library holds on its page there, its day still being read', () => {
    const [section] = requestSectionsOf({
      page: REQUESTS_PAGES.added,
      list,
      details,
      ...pictures,
    })
    expect(section?.cards[0]).toMatchObject({ title: SILO.title, target: itemTarget(40) })
    expect(section?.cards[0]?.upcoming).toMatchObject({
      released: { release: null, isReading: true },
      ratings: [],
      standing: { label: REQUESTS_COPY.requests.inLibrary, tone: STANDING_TONES.good },
    })
  })

  it('holds no section with nothing requested', () => {
    expect(
      requestSectionsOf({
        page: REQUESTS_PAGES.pending,
        list: listOf({}),
        details,
        ...pictures,
      }),
    ).toEqual([])
  })
})

describe('everyoneSectionsOf', () => {
  it('names the account that asked, and the downloader where nobody did', () => {
    const [section] = everyoneSectionsOf({
      requests: [
        { ...requestOf({}), requestedBy: 'account-1' },
        {
          ...requestOf({ tmdbId: SILO.tmdbId, type: SILO.type, title: SILO.title }),
          requestedBy: null,
        },
      ],
      names: new Map([['account-1', 'ada@example.com']]),
    })
    expect(section?.cards[0]?.line).toContain('ada@example.com')
    expect(section?.cards[1]?.line).toContain(REQUESTS_COPY.everyone.downloaders.show)
  })
})

describe('upcomingPageOf', () => {
  it("lays the title out as an item's page: facts, directors, cast and the request's notes", () => {
    const page = upcomingPageOf({ details: DETAILS, notes: ['A note'], ...pictures })
    expect(page.hero).toMatchObject({
      title: DUNE.title,
      byline: null,
      directors: [
        {
          key: '1',
          name: 'Denis Villeneuve',
          target: {
            kind: ROUTE_TARGETS.person,
            personId: 1,
            department: FILMOGRAPHY_DEPARTMENTS.directing,
          },
        },
      ],
      tagline: DETAILS.tagline,
      summary: DETAILS.summary,
      notes: ['A note'],
    })
    expect(page.hero).toMatchObject({
      released: { release: { state: RELEASE_STATES.out }, isReading: false },
      ratings: [],
      facts: [REQUESTS_COPY.upcomingKinds.movie, REQUESTS_COPY.minutes(165), 'Science Fiction'],
    })
    expect(
      upcomingPageOf({
        details: { ...DETAILS, ratings: COPPER_RATINGS },
        notes: [],
        ...pictures,
      }).hero.ratings,
    ).toEqual(COPPER_RATINGS)
    expect(page.hero.backdrop?.uri).toContain('/api/images/backdrop/dune-wide.jpg')
    expect(page.cast.map(({ name }) => name)).toEqual(['Zendaya'])
    expect(page.cast.map(({ target }) => target)).toEqual([
      { kind: ROUTE_TARGETS.person, personId: 2, department: FILMOGRAPHY_DEPARTMENTS.acting },
    ])
  })
})
