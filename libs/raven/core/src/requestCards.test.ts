import { describe, expect, it } from 'bun:test'

import {
  ITEM_TYPES,
  REQUEST_STATUSES,
  type TitleRequest,
  type TitleRequests,
  type Upcoming,
  UPCOMING_SHELVES,
  requestKeyOf,
} from '@/contract'
import { REQUESTS_SEARCH_PLACE, searchRunOf, upcomingShelvesOf } from '@/requestCards'
import { REQUESTS_COPY } from '@/requestsCopy'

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

const REQUEST: TitleRequest = {
  type: DUNE.type,
  tmdbId: DUNE.tmdbId,
  title: DUNE.title,
  status: REQUEST_STATUSES.searching,
  requestedAt: '2026-11-20T15:00:00.000Z',
  isMine: true,
  isHeld: false,
  libraryItemId: null,
}

const LIST: TitleRequests = {
  requests: [REQUEST],
  budget: { limit: 5, left: 3, nextAt: null, isUnlimited: false },
  kinds: { movie: true, show: true },
}

describe('upcomingShelvesOf', () => {
  it("shelves what is announced under the web's headings, leaving an empty shelf out", () => {
    const shelves = upcomingShelvesOf({ upcoming: UPCOMING, list: undefined, held: new Set() })
    expect(shelves.map(({ shelf, heading }) => [shelf, heading])).toEqual([
      [UPCOMING_SHELVES.movies, REQUESTS_COPY.shelves.movies],
      [UPCOMING_SHELVES.documentaries, REQUESTS_COPY.shelves.documentaries],
    ])
    expect(shelves[0]?.cards[0]).toMatchObject({
      key: `${UPCOMING_SHELVES.movies}:${requestKeyOf(DUNE)}`,
      title: DUNE,
      isRequested: false,
    })
  })

  it('checks a title requested through Raven, and one its downloader holds', () => {
    const [movies, documentaries] = upcomingShelvesOf({
      upcoming: UPCOMING,
      list: LIST,
      held: new Set([requestKeyOf(SILO)]),
    })
    expect(movies?.cards[0]?.isRequested).toBe(true)
    expect(movies?.cards[0]?.line).toContain(REQUESTS_COPY.statuses.searching.label)
    expect(documentaries?.cards[0]?.isRequested).toBe(true)
    expect(documentaries?.cards[0]?.line).toContain(REQUESTS_COPY.kinds.show)
  })
})

describe('searchRunOf', () => {
  it("names each found title's kind, keyed apart from the shelves", () => {
    const run = searchRunOf({ found: [DUNE, SILO], list: undefined, held: new Set() })
    expect(run.map((card) => card.key)).toEqual([
      `${REQUESTS_SEARCH_PLACE}:${requestKeyOf(DUNE)}`,
      `${REQUESTS_SEARCH_PLACE}:${requestKeyOf(SILO)}`,
    ])
    expect(run.map((card) => card.line)).toEqual([
      expect.stringContaining(REQUESTS_COPY.kinds.movie),
      expect.stringContaining(REQUESTS_COPY.kinds.show),
    ])
  })
})
