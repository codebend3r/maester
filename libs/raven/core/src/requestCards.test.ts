import { describe, expect, it } from 'bun:test'

import {
  type FoundTitle,
  ITEM_TYPES,
  REQUEST_STATUSES,
  type TitleRequest,
  type TitleRequests,
  type Upcoming,
  UPCOMING_SHELVES,
  type UpcomingTitle,
  requestKeyOf,
} from '@/contract'
import {
  REQUESTS_SEARCH_PLACE,
  missingTitlesOf,
  requestCardStandingOf,
  searchRunOf,
  STANDING_TONES,
  statusStandingOf,
  upcomingShelfCardsOf,
  upcomingShelvesOf,
} from '@/requestCards'
import { REQUESTS_COPY } from '@/requestsCopy'
import { SHOWN_STATUSES } from '@/titleRequests'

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

describe('where a request stands', () => {
  it('colours a copy not found yet apart from one on its way', () => {
    expect(statusStandingOf(SHOWN_STATUSES.notDownloadable).tone).toBe(STANDING_TONES.waiting)
    expect(statusStandingOf(SHOWN_STATUSES.willDownload).tone).toBe(STANDING_TONES.good)
    expect(statusStandingOf(SHOWN_STATUSES.searching).tone).toBe(STANDING_TONES.quiet)
  })

  it('says a request a library holds is in it', () => {
    expect(requestCardStandingOf({ ...REQUEST, libraryItemId: 7 })).toEqual({
      label: REQUESTS_COPY.requests.inLibrary,
      tone: STANDING_TONES.good,
    })
    expect(requestCardStandingOf(REQUEST)).toEqual(statusStandingOf(SHOWN_STATUSES.searching))
  })
})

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
      notes: [],
      standing: null,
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
    expect(movies?.cards[0]?.standing).toEqual(statusStandingOf(SHOWN_STATUSES.searching))
    expect(documentaries?.cards[0]?.isRequested).toBe(true)
    expect(documentaries?.cards[0]).toMatchObject({
      notes: [REQUESTS_COPY.kinds.show],
      standing: null,
    })
  })
})

describe('searchRunOf', () => {
  const missing = (title: UpcomingTitle): FoundTitle => ({ ...title, libraryItemId: null })

  it("names each found title's kind, keyed apart from the shelves", () => {
    const run = searchRunOf({ found: [DUNE, SILO].map(missing), list: undefined, held: new Set() })
    expect(run.map((card) => card.key)).toEqual([
      `${REQUESTS_SEARCH_PLACE}:${requestKeyOf(DUNE)}`,
      `${REQUESTS_SEARCH_PLACE}:${requestKeyOf(SILO)}`,
    ])
    expect(run.map((card) => card.notes)).toEqual([
      [REQUESTS_COPY.kinds.movie],
      [REQUESTS_COPY.kinds.show],
    ])
  })

  it('says a title is in the library in place of its request, with no check to wait by', () => {
    const [card] = searchRunOf({
      found: [{ ...DUNE, libraryItemId: 40 }],
      list: LIST,
      held: new Set([requestKeyOf(DUNE)]),
    })
    expect(card?.standing).toEqual({
      label: REQUESTS_COPY.requests.inLibrary,
      tone: STANDING_TONES.good,
    })
    expect(card?.isRequested).toBe(false)
  })
})

describe('missingTitlesOf', () => {
  it('keeps the titles no library holds', () => {
    const silo = { ...SILO, libraryItemId: null }
    expect(missingTitlesOf([{ ...DUNE, libraryItemId: 40 }, silo])).toEqual([silo])
  })
})

describe('upcomingShelfCardsOf', () => {
  const pageOf = (titles: UpcomingTitle[]) => ({ titles, next: null })

  it('runs the pages read so far together, each title once, named as on Discover', () => {
    const { cards, isAllRequested } = upcomingShelfCardsOf({
      shelf: UPCOMING_SHELVES.documentaries,
      pages: [pageOf([DUNE, SILO]), pageOf([SILO])],
      list: LIST,
      isHidingRequested: false,
    })
    expect(cards.map(({ title, isRequested }) => [title.title, isRequested])).toEqual([
      [DUNE.title, true],
      [SILO.title, false],
    ])
    expect(cards[1]?.notes).toEqual([REQUESTS_COPY.kinds.show])
    expect(isAllRequested).toBe(false)
  })

  it('leaves out what is requested once asked to, and says when that was everything', () => {
    const hiding = { shelf: UPCOMING_SHELVES.movies, list: LIST, isHidingRequested: true }
    const some = upcomingShelfCardsOf({ ...hiding, pages: [pageOf([DUNE, SILO])] })
    expect(some.cards.map(({ title }) => title.title)).toEqual([SILO.title])
    expect(some.isAllRequested).toBe(false)
    expect(upcomingShelfCardsOf({ ...hiding, pages: [pageOf([DUNE])] })).toEqual({
      cards: [],
      isAllRequested: true,
    })
    expect(upcomingShelfCardsOf({ ...hiding, pages: [] }).isAllRequested).toBe(false)
  })
})
