import { describe, expect, it } from 'bun:test'

import {
  CREDIT_JOBS,
  ITEM_TYPES,
  REQUESTS_COPY,
  REQUESTS_PAGES,
  REQUEST_STATUSES,
  type TitleRequest,
  type TitleRequests,
  UPCOMING_KINDS,
  type Upcoming,
  type UpcomingDetails,
  createApiClient,
  requestCardLineOf,
  requestKeyOf,
  upcomingCardLineOf,
} from '@raven/core'

import { CARD_CHECKS } from '@/queries/cards'
import {
  everyoneSectionsOf,
  requestSectionsOf,
  searchSectionsOf,
  upcomingPageOf,
  upcomingSectionsOf,
} from '@/queries/upcomingCards'
import { ROUTE_TARGETS, itemTarget } from '@/routes'

const ORIGIN = 'https://raven.test'

const pictures = {
  api: createApiClient({ baseUrl: ORIGIN, fetch: async () => Promise.reject(new Error('unused')) }),
  headersFor: () => ({}),
}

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

  it("wears core's line, naming the kind only on a shelf that holds movies and shows", () => {
    const request = requestOf({})
    const [movies, documentaries] = upcomingSectionsOf({
      upcoming: UPCOMING,
      list: listOf({ requests: [request] }),
      held: new Set(),
      ...pictures,
    })
    expect(movies?.cards[0]?.line).toBe(
      upcomingCardLineOf({ title: DUNE, isKindShown: false, request }),
    )
    expect(documentaries?.cards[0]?.line).toBe(
      upcomingCardLineOf({ title: SILO, isKindShown: true, request: null }),
    )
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

describe('searchSectionsOf', () => {
  it('lays what a search found out as one run of posters naming their kinds, and checks the requested', () => {
    const list = listOf({ requests: [requestOf({})] })
    const [run] = searchSectionsOf({ found: [DUNE, SILO], list, held: new Set(), ...pictures })
    expect(run?.title).toBeNull()
    expect(run?.cards.map((card) => [card.title, card.check])).toEqual([
      [DUNE.title, CARD_CHECKS.requested],
      [SILO.title, null],
    ])
    expect(run?.cards[1]?.line).toContain(REQUESTS_COPY.kinds.show)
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
  const details = new Map([[`${DUNE.type}:${DUNE.tmdbId}`, DETAILS]])

  it('keeps a request on its way under Pending, with its poster from its own details', () => {
    const [section] = requestSectionsOf({
      page: REQUESTS_PAGES.pending,
      list,
      details,
      ...pictures,
    })
    expect(section?.cards.map(({ title }) => title)).toEqual([DUNE.title])
    expect(section?.cards[0]?.picture?.uri).toContain('/api/images/poster/dune.jpg')
    expect(section?.cards[0]?.line).toBe(
      requestCardLineOf({ request: pending, released: DETAILS.released }),
    )
  })

  it('opens a request a library holds on its page there', () => {
    const [section] = requestSectionsOf({
      page: REQUESTS_PAGES.added,
      list,
      details,
      ...pictures,
    })
    expect(section?.cards[0]).toMatchObject({ title: SILO.title, target: itemTarget(40) })
    expect(section?.cards[0]?.line).toContain(REQUESTS_COPY.requests.inLibrary)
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
      byline: REQUESTS_COPY.directedBy('Denis Villeneuve'),
      tagline: DETAILS.tagline,
      summary: DETAILS.summary,
      notes: ['A note'],
    })
    expect(page.hero.facts).toEqual(
      expect.arrayContaining([
        REQUESTS_COPY.upcomingKinds.movie,
        REQUESTS_COPY.minutes(165),
        'Science Fiction',
      ]),
    )
    expect(page.hero.facts).not.toContain(REQUESTS_COPY.metacritic(81))
    expect(
      upcomingPageOf({ details: { ...DETAILS, metacritic: 81 }, notes: [], ...pictures }).hero
        .facts,
    ).toContain('Metacritic 81')
    expect(page.hero.backdrop?.uri).toContain('/api/images/backdrop/dune-wide.jpg')
    expect(page.cast.map(({ name }) => name)).toEqual(['Zendaya'])
    expect(page.cast.map(({ target }) => target)).toEqual([
      { kind: ROUTE_TARGETS.person, personId: 2 },
    ])
  })
})
