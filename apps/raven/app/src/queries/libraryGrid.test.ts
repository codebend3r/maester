import { describe, expect, it } from 'bun:test'
import {
  AUTH_HEADERS,
  ITEM_TYPES,
  LIBRARY_KINDS,
  LIBRARY_VIEWS,
  MATCH_STATES,
  MEDIA_GROUPINGS,
  MEDIA_SORTS,
  RATING_KINDS,
  RATING_SOURCES,
  type LibrarySettings,
} from '@raven/core'
import { mediaItemFor } from '@raven/native/testing'

import { CARD_SHAPES } from '@/queries/cards'
import {
  CARD_FACES,
  type GridCell,
  type GridSection,
  isReadCell,
  librarySectionsOf,
  slotKeyOf,
  slotOfKey,
} from '@/queries/libraryGrid'
import { SORT_BADGES } from '@/queries/sortBadge'
import { FILMS, NAS, SERIES } from '@/test/homeServer'
import { ASHFALL_GATE, BUSBOYS, NIGHT_TRAIN, libraryApi } from '@/test/libraryServer'
import { ROUTE_TARGETS } from '@/routes'

const COOKIE = { [AUTH_HEADERS.cookie]: 'raven_unlock=u.1' }
const NOW = new Date('2026-10-20T00:00:00.000Z')
const pictures = { api: libraryApi(), headersFor: () => COOKIE, now: NOW }

const settingsWith = (change: Partial<LibrarySettings>): LibrarySettings => ({
  ...FILMS.settings,
  ...change,
})

const EPISODE = mediaItemFor({
  id: 70,
  libraryId: SERIES.id,
  title: 'Harbour Lights',
  fileName: 'Harbour Lights - S01E01.mkv',
  folder: 'Harbour Lights/Season 1',
  match: MATCH_STATES.unmatched,
})

const ASHFALL_SHOW = {
  show: { ...BUSBOYS.item!, id: 60, title: 'Ashfall', type: ITEM_TYPES.show, year: 2020 },
  episodes: 8,
  latestAired: null,
  seasons: 1,
  totalEpisodes: 8,
  libraryId: null,
  watchedEpisodes: 0,
  endedYear: 2022,
  addedAt: '2026-10-16T00:00:00.000Z',
  bitrate: null,
  next: null,
}

// The cards a section has read, leaving out the places still waiting for their page.
const readOf = (section: GridSection<GridCell> | undefined) =>
  (section?.cards ?? []).filter(isReadCell)

describe('librarySectionsOf', () => {
  it('lays a movies library out as one run of posters, each under its year in a title sort', () => {
    const sections = librarySectionsOf({
      settings: FILMS.settings,
      listing: { shows: [], files: [ASHFALL_GATE, BUSBOYS, NIGHT_TRAIN] },
      ...pictures,
    })
    expect(sections).toHaveLength(1)
    const [all] = sections
    expect(all!.title).toBeNull()
    expect(all!.shape).toBe(CARD_SHAPES.poster)
    expect(readOf(all).map(({ title, line }) => [title, line])).toEqual([
      ['Ashfall Gate', '2021'],
      ['Busboys', '2026'],
      ['Night Train', '2025'],
    ])
    expect(readOf(all)[1]).toMatchObject({
      key: slotKeyOf(1),
      target: { kind: ROUTE_TARGETS.item, itemId: 51, libraryId: FILMS.id, fileId: null },
      picture: { uri: `${NAS.origin}/api/pictures/items/51/poster/p51`, headers: COOKIE },
    })
  })

  it('has each card say the value its listing is sorted by, as the web cards do', () => {
    const [all] = librarySectionsOf({
      settings: settingsWith({ sort: MEDIA_SORTS.added }),
      listing: { shows: [], files: [BUSBOYS] },
      ...pictures,
    })
    expect(readOf(all)[0]!.line).toBe('Added 4 days ago')
  })

  it('has a film wear the value its library is sorted by, whichever it is', () => {
    const score = {
      source: RATING_SOURCES.tmdb,
      kind: RATING_KINDS.audience,
      value: 8.2,
      votes: 26_000,
    }
    const media = {
      ...BUSBOYS,
      size: 4_900_000_000,
      item: { ...BUSBOYS.item!, released: '2026-03-07', ratings: [score] },
    }
    const badgeFor = (sort: LibrarySettings['sort']) =>
      readOf(
        librarySectionsOf({
          settings: settingsWith({ sort, ratingsSource: RATING_SOURCES.metacritic }),
          listing: { shows: [], files: [media] },
          ...pictures,
        })[0],
      )[0]!.sortBadge
    const words = { kind: SORT_BADGES.words }

    expect(badgeFor(MEDIA_SORTS.ratingHigh)).toEqual({
      kind: SORT_BADGES.score,
      score,
      source: RATING_SOURCES.metacritic,
    })
    expect(badgeFor(MEDIA_SORTS.added)).toEqual({
      ...words,
      text: '4d ago',
      said: 'Added 4 days ago',
    })
    expect(badgeFor(MEDIA_SORTS.yearNew)).toEqual({
      ...words,
      text: 'Mar 7, 2026',
      said: 'Mar 7, 2026',
    })
    expect(badgeFor(MEDIA_SORTS.largest)).toEqual({ ...words, text: '4.9 GB', said: '4.9 GB' })
    expect(badgeFor(MEDIA_SORTS.title)).toBeNull()
  })

  it('has a show wear the value its library is sorted by, as a film does', () => {
    const score = {
      source: RATING_SOURCES.metacritic,
      kind: RATING_KINDS.critic,
      value: 8.8,
      votes: null,
    }
    const entry = { ...ASHFALL_SHOW, show: { ...ASHFALL_SHOW.show, ratings: [score] } }
    const cardFor = (sort: LibrarySettings['sort']) =>
      readOf(
        librarySectionsOf({
          settings: {
            ...SERIES.settings,
            sort,
            view: LIBRARY_VIEWS.grid,
            ratingsSource: RATING_SOURCES.metacritic,
          },
          listing: { shows: [entry], files: [] },
          ...pictures,
        })[0],
      )[0]!
    expect(cardFor(MEDIA_SORTS.ratingHigh)).toMatchObject({
      line: null,
      sortBadge: { kind: SORT_BADGES.score, score },
    })
    expect(cardFor(MEDIA_SORTS.added)).toMatchObject({
      line: 'Added 4 days ago',
      sortBadge: { kind: SORT_BADGES.words, text: '4d ago', said: 'Added 4 days ago' },
    })
    expect(cardFor(MEDIA_SORTS.title).sortBadge).toBeNull()
  })

  it("gives a film its row's words: its release, its picture and codec, and the library's score", () => {
    const scored = {
      ...BUSBOYS,
      item: {
        ...BUSBOYS.item!,
        ratings: [
          { source: RATING_SOURCES.tmdb, kind: RATING_KINDS.audience, value: 8.2, votes: 26_000 },
        ],
      },
    }
    const [all] = librarySectionsOf({
      settings: settingsWith({ ratingsSource: RATING_SOURCES.metacritic }),
      listing: { shows: [], files: [scored, ASHFALL_GATE] },
      ...pictures,
    })
    expect(readOf(all).map(({ rowFacts }) => rowFacts)).toEqual([
      ['2026', '1080p', 'HEVC'],
      ['2021', '1080p', 'HEVC'],
    ])
    // No Metascore, so TMDB's stands in, as on the web.
    expect(readOf(all).map(({ rowScore }) => rowScore?.source)).toEqual([
      RATING_SOURCES.tmdb,
      undefined,
    ])
  })

  it("gives a show its row's words: the years it ran, and no score until it has one", () => {
    const [shows] = librarySectionsOf({
      settings: { ...SERIES.settings, view: LIBRARY_VIEWS.list },
      listing: { shows: [ASHFALL_SHOW], files: [] },
      ...pictures,
    })
    expect(readOf(shows)[0]).toMatchObject({ rowFacts: ['2020 to 2022'], rowScore: null })
  })

  it('buckets the grouped view as the web groups it, each bucket with its count', () => {
    const pending = { ...NIGHT_TRAIN, match: MATCH_STATES.unmatched, item: null }
    const sections = librarySectionsOf({
      settings: settingsWith({ view: LIBRARY_VIEWS.grouped, groupBy: MEDIA_GROUPINGS.match }),
      listing: { shows: [], files: [ASHFALL_GATE, BUSBOYS, pending] },
      ...pictures,
    })
    expect(sections.map(({ key, title, count }) => [key, title, count])).toEqual([
      ['group:matched', 'Matched', '2 videos'],
      ['group:unmatched', 'Not matched', '1 video'],
    ])
    expect(readOf(sections[1]).map(({ title }) => title)).toEqual(['Night Train'])
  })

  it('lays a library that is never matched out as frame grabs with their lengths', () => {
    const clip = mediaItemFor({ id: 80, title: 'Pier at dusk', duration: 125 })
    const [all] = librarySectionsOf({
      settings: settingsWith({ kind: LIBRARY_KINDS.other }),
      listing: { shows: [], files: [clip] },
      ...pictures,
    })
    expect(all!.shape).toBe(CARD_SHAPES.wide)
    expect(readOf(all)[0]).toMatchObject({
      title: 'Pier at dusk',
      line: '2m',
      picture: { uri: `${NAS.origin}/api/media/80/thumbnail?v=1`, headers: COOKIE },
    })
  })

  it("lays a show library's shows out as one run of posters under their years in the tiles view", () => {
    const sections = librarySectionsOf({
      settings: { ...SERIES.settings, view: LIBRARY_VIEWS.tiles },
      listing: {
        shows: [
          {
            show: { ...BUSBOYS.item!, id: 60, title: 'Ashfall', type: ITEM_TYPES.show, year: 2020 },
            episodes: 8,
            latestAired: null,
            seasons: 1,
            totalEpisodes: 8,
            libraryId: null,
            watchedEpisodes: 0,
            endedYear: 2022,
            addedAt: '2026-10-16T00:00:00.000Z',
            bitrate: null,
            next: null,
          },
        ],
        files: [],
      },
      ...pictures,
    })
    expect(sections.map(({ key, title }) => [key, title])).toEqual([['shows', null]])
    expect(readOf(sections[0])[0]).toMatchObject({
      key: slotKeyOf(0),
      title: 'Ashfall',
      line: '2020 to 2022',
      target: { kind: ROUTE_TARGETS.item, itemId: 60, libraryId: null, fileId: null },
    })
  })

  it("draws a show library's shows in the grid view as the web's wide show cards", () => {
    const [shows] = librarySectionsOf({
      settings: { ...SERIES.settings, view: LIBRARY_VIEWS.grid, sort: MEDIA_SORTS.added },
      listing: {
        shows: [ASHFALL_SHOW, { ...ASHFALL_SHOW, seasons: undefined, totalEpisodes: 1 }],
        files: [],
      },
      ...pictures,
    })
    expect(shows!.faces).toBe(CARD_FACES.panels)
    expect(readOf(shows).map(({ line, facts }) => [line, facts])).toEqual([
      ['Added 4 days ago', '1 season · 8 episodes'],
      ['Added 4 days ago', '1 episode'],
    ])
  })

  it("leaves a show library's shows in the list view as rows, with no panels", () => {
    const [shows] = librarySectionsOf({
      settings: { ...SERIES.settings, view: LIBRARY_VIEWS.list },
      listing: { shows: [ASHFALL_SHOW], files: [] },
      ...pictures,
    })
    expect(shows!.faces).toBe(CARD_FACES.cards)
  })

  it("puts a show library's files no show was found for after its shows, by show folder", () => {
    const second = { ...EPISODE, id: 71, fileName: 'Harbour Lights - S01E02.mkv' }
    const sections = librarySectionsOf({
      settings: SERIES.settings,
      listing: { shows: [], files: [EPISODE, second] },
      ...pictures,
    })
    expect(sections.map(({ key, title, count }) => [key, title, count])).toEqual([
      ['folder:Harbour Lights', 'Harbour Lights', 'Not matched, 2 episodes'],
    ])
    expect(sections[0]!.shape).toBe(CARD_SHAPES.wide)
  })

  it("keeps a show library's shows one open run beside files no show was found for", () => {
    const sections = librarySectionsOf({
      settings: SERIES.settings,
      listing: { shows: [ASHFALL_SHOW], files: [EPISODE] },
      ...pictures,
    })
    expect(sections.map(({ key, title, count }) => [key, title, count])).toEqual([
      ['shows', null, null],
      ['folder:Harbour Lights', 'Harbour Lights', 'Not matched, 1 episode'],
    ])
  })

  it('keeps a place for every entry of a paged listing, an empty card where its page is not read', () => {
    const [all] = librarySectionsOf({
      settings: FILMS.settings,
      listing: { shows: [], files: [ASHFALL_GATE, null, NIGHT_TRAIN] },
      ...pictures,
    })
    expect(all!.cards.map(({ key }) => key)).toEqual([0, 1, 2].map(slotKeyOf))
    expect(all!.cards[1]).toEqual({ key: slotKeyOf(1), shape: CARD_SHAPES.poster, isWaiting: true })
    expect(readOf(all).map(({ title }) => title)).toEqual(['Ashfall Gate', 'Night Train'])
  })

  it("keys a TV library's waiting shows as posters, by their place", () => {
    const [shows] = librarySectionsOf({
      settings: SERIES.settings,
      listing: { shows: [null, ASHFALL_SHOW], files: [] },
      ...pictures,
    })
    expect(shows!.cards[0]).toEqual({
      key: slotKeyOf(0),
      shape: CARD_SHAPES.poster,
      isWaiting: true,
    })
    expect(readOf(shows).map(({ key }) => key)).toEqual([slotKeyOf(1)])
  })
})

describe('slotOfKey', () => {
  it("reads a place back off its cell's key, and nothing off any other card's", () => {
    expect(slotOfKey(slotKeyOf(42))).toBe(42)
    expect(slotOfKey('media:31')).toBeNull()
  })
})
