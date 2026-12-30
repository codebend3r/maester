import {
  ITEM_TYPES,
  LIBRARY_KINDS,
  LISTING_FILTERS,
  type ListingFilter,
  type ListingFilters,
  MATCH_STATES,
  MEDIA_SORTS,
  RATING_SOURCES,
  WATCHED_FILTERS,
} from '@raven/core'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { LibrariesRepository } from '@/libraries/librariesRepository'
import { MediaIndex } from '@/media/mediaIndex'
import type { AccountKey } from '@/media/viewingAccountKeys'
import { WatchedRepository } from '@/media/watchedRepository'
import { BLANK_ITEM, type FetchedItem } from '@/metadata/tmdbShapes'
import { testDatabase } from '@/test/database'
import { TEST_ACCOUNTS, listingPagesOf, repositories } from '@/test/repositories'

const PROBE = {
  duration: 60,
  width: 1920,
  height: 1080,
  videoCodec: 'h264',
  videoBitDepth: 8,
  hdr: false,
  isDolbyVisionOnly: false,
  dolbyVisionProfile: null,
  audioCodec: 'aac',
  audioChannels: 2,
  bitrate: 5_000_000,
}

const TRACKS = { audio: [], subtitles: [], defaultAudio: null, frameRate: 24 }

const account = TEST_ACCOUNTS.a

type Film = Pick<FetchedItem, 'title' | 'released' | 'genres' | 'studios'> & {
  frame: { width: number; height: number }
  score: number | null
}

const UHD = { width: 3840, height: 2160 }
const FULL_HD = { width: 1920, height: 1080 }

const FILMS: readonly Film[] = [
  {
    title: 'Alien',
    released: '1979-05-25',
    genres: ['Horror', 'Science Fiction'],
    studios: ['20th Century Fox'],
    frame: UHD,
    score: 8.5,
  },
  {
    title: 'Heat',
    released: '1995-12-15',
    genres: ['Crime', 'Drama'],
    studios: ['Warner Bros. Pictures'],
    frame: FULL_HD,
    score: 7.9,
  },
  {
    title: 'Ronin',
    released: '1998-09-25',
    genres: ['Crime', 'Thriller'],
    studios: ['Warner Bros. Pictures'],
    frame: UHD,
    score: 7,
  },
  {
    title: 'Arrival',
    released: '2016-11-11',
    genres: ['Drama', 'Science Fiction'],
    studios: [],
    frame: FULL_HD,
    score: null,
  },
]

type AskedProps = { filters?: ListingFilters; search?: string; as?: AccountKey }

type CountsProps = AskedProps & { filter: ListingFilter }

describe("a movie library's filters", () => {
  const database = testDatabase('raven-filters-')
  const state = { libraryId: 0 }
  const files = new Map<string, number>()
  const idOf = (title: string): number => {
    const id = files.get(title)
    if (id === undefined) throw new Error(`${title} is not in the library`)
    return id
  }
  const facetsOf = (props: AskedProps) =>
    repositories(database.get()).filterer.facets({
      libraryId: state.libraryId,
      isShows: false,
      search: props.search ?? '',
      filters: props.filters ?? {},
      source: RATING_SOURCES.tmdb,
      account: props.as ?? account,
    })
  const countsOf = (props: CountsProps) =>
    facetsOf(props)
      .filters.find(({ filter }) => filter === props.filter)
      ?.choices.map(({ label, count }) => `${label} ${count}`)
  const titlesOf = (props: AskedProps) =>
    listingPagesOf(database.get())
      .mediaPage({
        libraryId: state.libraryId,
        sort: MEDIA_SORTS.title,
        seed: 0,
        search: props.search ?? '',
        filters: props.filters,
        offset: 0,
        limit: 60,
        account: props.as ?? account,
      })
      .items.map(({ item, title }) => item?.title ?? title)

  beforeAll(async () => {
    await database.open()
    const library = new LibrariesRepository(database.get()).create({
      name: 'Films',
      paths: ['/m'],
      settings: { kind: LIBRARY_KINDS.movies, ratingsSource: RATING_SOURCES.tmdb },
    })
    state.libraryId = library.id
    const { metadata, studios } = repositories(database.get())
    const index = new MediaIndex(database.get())
    const { db } = database.get()
    FILMS.forEach(({ frame, score, ...film }) => {
      const itemId = metadata.save({
        item: { ...BLANK_ITEM, ...film, type: ITEM_TYPES.movie, tmdbId: film.title, number: null },
      })
      studios.replace({ itemId, names: film.studios })
      if (score !== null) {
        db.prepare('INSERT OR REPLACE INTO ratings (item_id, source, value) VALUES (?, ?, ?)').run(
          itemId,
          RATING_SOURCES.tmdb,
          score,
        )
      }
      const id = index.insert({
        libraryId: library.id,
        kind: LIBRARY_KINDS.movies,
        file: { path: `/m/${film.title}.mkv`, root: '/m', size: 100, mtimeMs: 1 },
      })
      index.saveProbe({ id, probe: { ...PROBE, ...frame }, tracks: TRACKS, chapters: [] })
      metadata.link({ mediaIds: [id], itemIds: [itemId] })
      db.prepare('UPDATE media SET match = ? WHERE id = ?').run(MATCH_STATES.matched, id)
      files.set(film.title, id)
    })
    new WatchedRepository(database.get()).set({
      cards: [{ files: [{ id: idOf('Heat'), duration: 60 }] }],
      watched: true,
      at: new Date(),
      account,
    })
    db.prepare(
      `INSERT INTO playback_progress (account_id, media_id, position, updated_at)
       VALUES (?, ?, 20, '2026-01-01T00:00:00.000Z')`,
    ).run(account, idOf('Ronin'))
  })

  afterAll(database.close)

  it('lists every value the library holds, each with how many titles it would list', () => {
    expect(countsOf({ filter: LISTING_FILTERS.watched })).toEqual([
      'Unwatched 2',
      'In progress 1',
      'Finished 1',
    ])
    expect(countsOf({ filter: LISTING_FILTERS.genre })).toEqual([
      'Crime 2',
      'Drama 2',
      'Horror 1',
      'Science Fiction 2',
      'Thriller 1',
    ])
    expect(countsOf({ filter: LISTING_FILTERS.decade })).toEqual(['2010s 1', '1990s 2', '1970s 1'])
    expect(countsOf({ filter: LISTING_FILTERS.resolution })).toEqual(['4K 2', '1080p 2'])
    expect(countsOf({ filter: LISTING_FILTERS.score })).toEqual([
      '80% and up 1',
      '70% and up 3',
      '60% and up 3',
      '50% and up 3',
    ])
    expect(facetsOf({})).toMatchObject({ whole: 4, total: 4 })
  })

  it('widens a listing by two values of a filter, and narrows it by another filter', () => {
    expect(titlesOf({ filters: { genre: ['Horror', 'Crime'] } })).toEqual([
      'Alien',
      'Heat',
      'Ronin',
    ])
    expect(titlesOf({ filters: { genre: ['Horror', 'Crime'], decade: ['1990'] } })).toEqual([
      'Heat',
      'Ronin',
    ])
    expect(titlesOf({ filters: { genre: ['Crime'] }, search: 'ron' })).toEqual(['Ronin'])
  })

  it("counts a filter's values under what the others have picked, and keeps those that find nothing", () => {
    const filters = { genre: ['Horror'] }
    expect(facetsOf({ filters })).toMatchObject({ whole: 4, total: 1 })
    // Its own picks do not narrow it: each line says what picking that one would list.
    expect(countsOf({ filters, filter: LISTING_FILTERS.genre })).toEqual([
      'Crime 2',
      'Drama 2',
      'Horror 1',
      'Science Fiction 2',
      'Thriller 1',
    ])
    expect(countsOf({ filters, filter: LISTING_FILTERS.decade })).toEqual([
      '2010s 0',
      '1990s 0',
      '1970s 1',
    ])
  })

  it('goes by what each account watched, however much of the rest is remembered', () => {
    expect(titlesOf({ filters: { watched: [WATCHED_FILTERS.finished] } })).toEqual(['Heat'])
    expect(titlesOf({ filters: { watched: [WATCHED_FILTERS.inProgress] } })).toEqual(['Ronin'])
    expect(
      titlesOf({ filters: { watched: [WATCHED_FILTERS.finished] }, as: TEST_ACCOUNTS.b }),
    ).toEqual([])
    expect(countsOf({ filter: LISTING_FILTERS.watched, as: TEST_ACCOUNTS.b })).toEqual([
      'Unwatched 4',
      'In progress 0',
      'Finished 0',
    ])
  })

  it('counts and marks a filtered listing by what it lists alone', () => {
    const index = listingPagesOf(database.get()).mediaIndex({
      libraryId: state.libraryId,
      sort: MEDIA_SORTS.title,
      search: '',
      filters: { genre: ['Crime'] },
      source: RATING_SOURCES.tmdb,
      account,
    })
    expect(index.total).toBe(2)
    const at = (label: string) => index.jumps?.marks.find((mark) => mark.label === label)?.at
    expect([at('A'), at('H'), at('R')]).toEqual([null, 0, 1])
  })
})

describe("a TV library's filters", () => {
  const database = testDatabase('raven-show-filters-')
  const state = { libraryId: 0 }
  const episodes = new Map<string, number[]>()

  const listed = (filters: ListingFilters | undefined) =>
    listingPagesOf(database.get()).showIndex({
      libraryId: state.libraryId,
      sort: MEDIA_SORTS.title,
      search: '',
      filters,
      source: RATING_SOURCES.tmdb,
      account,
    })

  beforeAll(async () => {
    await database.open()
    const library = new LibrariesRepository(database.get()).create({
      name: 'TV',
      paths: ['/tv'],
      settings: { kind: LIBRARY_KINDS.shows, ratingsSource: RATING_SOURCES.tmdb },
    })
    state.libraryId = library.id
    const { metadata } = repositories(database.get())
    const matched = database.get().db.prepare('UPDATE media SET match = ? WHERE id = ?')
    const index = new MediaIndex(database.get())
    const insert = (path: string): number =>
      index.insert({
        libraryId: library.id,
        kind: LIBRARY_KINDS.shows,
        file: { path, root: '/tv', size: 100, mtimeMs: 1 },
      })
    ;['Andor', 'Bluey', 'Dark'].forEach((title) => {
      const base = { ...BLANK_ITEM, title }
      const showId = metadata.save({
        item: { ...base, type: ITEM_TYPES.show, tmdbId: title, number: null, genres: [title] },
      })
      const seasonId = metadata.save({
        item: { ...base, type: ITEM_TYPES.season, tmdbId: `${title}-1`, number: 1 },
        parentId: showId,
      })
      const files = [1, 2].map((number) => {
        const episodeId = metadata.save({
          item: { ...base, type: ITEM_TYPES.episode, tmdbId: `${title}-1-${number}`, number },
          parentId: seasonId,
        })
        const id = insert(`/tv/${title} - S01E0${number}.mkv`)
        const frame = number === 1 ? UHD : FULL_HD
        index.saveProbe({ id, probe: { ...PROBE, ...frame }, tracks: TRACKS, chapters: [] })
        metadata.link({ mediaIds: [id], itemIds: [episodeId] })
        matched.run(MATCH_STATES.matched, id)
        return id
      })
      episodes.set(title, files)
    })
    insert('/tv/Zebra Home Video.mkv')
    const watch = (ids: readonly number[]) =>
      new WatchedRepository(database.get()).set({
        cards: ids.map((id) => ({ files: [{ id, duration: 60 }] })),
        watched: true,
        at: new Date(),
        account,
      })
    watch(episodes.get('Andor') ?? [])
    watch((episodes.get('Bluey') ?? []).slice(0, 1))
  })

  afterAll(database.close)

  it('finishes a show once all of it is watched, and has it in progress until then', () => {
    const facets = repositories(database.get()).filterer.facets({
      libraryId: state.libraryId,
      isShows: true,
      search: '',
      filters: {},
      source: RATING_SOURCES.tmdb,
      account,
    })
    const watched = facets.filters.find(({ filter }) => filter === LISTING_FILTERS.watched)
    expect(watched?.choices.map(({ count }) => count)).toEqual([1, 1, 1])
    // Each show has an episode in 4K and one in 1080p, so both list it.
    const resolution = facets.filters.find(({ filter }) => filter === LISTING_FILTERS.resolution)
    expect(resolution?.choices.map(({ label, count }) => `${label} ${count}`)).toEqual([
      '4K 3',
      '1080p 3',
    ])
  })

  it('leaves the files no show was found for out once anything is picked', () => {
    expect(listed(undefined)).toMatchObject({
      total: 3,
      unmatched: [{ fileName: 'Zebra Home Video.mkv' }],
    })
    expect(listed({ genre: ['Andor', 'Dark'] })).toMatchObject({ total: 2, unmatched: [] })
  })
})
