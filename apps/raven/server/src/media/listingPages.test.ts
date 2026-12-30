import {
  ITEM_TYPES,
  LIBRARY_KINDS,
  MATCH_STATES,
  MEDIA_SORTS,
  type MediaSort,
  type RatingSource,
  jumpScale,
  jumpStripOf,
  mediaEntryKey,
  showEntryKey,
} from '@raven/core'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { LibrariesRepository } from '@/libraries/librariesRepository'
import { MediaIndex } from '@/media/mediaIndex'
import { BLANK_ITEM, type FetchedItem } from '@/metadata/tmdbShapes'
import { WatchedRepository } from '@/media/watchedRepository'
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

const NAMES = [
  'Alpha',
  'Bravo',
  'Charlie',
  'Delta',
  'Echo',
  'Foxtrot',
  'Golf',
  'Hotel',
  'India',
  'Juliet',
  'Kilo',
  'Lima',
  'Mike',
  'November',
  'Oscar',
  'Papa',
  'Quebec',
  'Romeo',
  'Sierra',
  'Tango',
  'Uniform',
  'Victor',
  '12 Monkeys',
] as const

// Small pages, so every listing here runs over several.
const PAGE = 5

// Every sort but random, whose order the seed deals and its own test reads.
const ORDERED_SORTS = Object.values(MEDIA_SORTS).filter((sort) => sort !== MEDIA_SORTS.random)

const SORTS: readonly MediaSort[] = [
  MEDIA_SORTS.title,
  MEDIA_SORTS.titleDesc,
  MEDIA_SORTS.added,
  MEDIA_SORTS.largest,
  MEDIA_SORTS.bitrateHigh,
  MEDIA_SORTS.resolutionLow,
  MEDIA_SORTS.yearNew,
]

type PagesOfProps<T> = {
  total: number
  read: (offset: number) => T[]
}

// Every page of a listing from the first, laid end to end.
const pagesOf = <T>({ total, read }: PagesOfProps<T>): T[] =>
  Array.from({ length: Math.ceil(total / PAGE) }, (_, at) => read(at * PAGE)).flat()

describe("a library's videos a page at a time", () => {
  const database = testDatabase('raven-pages-')
  const state: { libraryId: number; source: RatingSource | null } = { libraryId: 0, source: null }
  const media = () => repositories(database.get()).media
  const pages = () => listingPagesOf(database.get())
  const account = TEST_ACCOUNTS.a
  const source = (): RatingSource => {
    if (state.source === null) throw new Error('The library is not made yet')
    return state.source
  }

  type ListedProps = { sort: MediaSort; search?: string; seed?: number }

  const wholeIds = ({ sort, search = '', seed = 0 }: ListedProps): number[] =>
    media()
      .list({ libraryId: state.libraryId, sort, search, seed, account })
      .map((item) => item.id)

  const pagedIds = ({ sort, search = '', seed = 0 }: ListedProps): number[] => {
    const read = (offset: number) =>
      pages().mediaPage({
        libraryId: state.libraryId,
        sort,
        search,
        seed,
        offset,
        limit: PAGE,
        account,
      })
    return pagesOf({ total: read(0).total, read: (offset) => read(offset).items }).map(
      (item) => item.id,
    )
  }

  beforeAll(async () => {
    await database.open()
    const index = new MediaIndex(database.get())
    const library = new LibrariesRepository(database.get()).create({ name: 'Films', paths: ['/m'] })
    state.libraryId = library.id
    state.source = library.settings.ratingsSource
    const added = database.get().db.prepare('UPDATE media SET added_at = ?, year = ? WHERE id = ?')
    NAMES.forEach((name, at) => {
      const id = index.insert({
        libraryId: library.id,
        kind: LIBRARY_KINDS.other,
        file: { path: `/m/${name}.mp4`, root: '/m', size: ((at * 7) % 11) * 1e9, mtimeMs: 1 },
      })
      added.run(
        `2025-${String((at % 12) + 1).padStart(2, '0')}-0${(at % 9) + 1}T00:00:00.000Z`,
        1990 + at,
        id,
      )
      // Every third file left unprobed, so the sorts with nothing known for it put it last.
      if (at % 3 !== 0)
        index.saveProbe({
          id,
          probe: { ...PROBE, bitrate: (at % 5) * 4_000_000, width: 640 * (at % 4) + 640 },
          tracks: TRACKS,
          chapters: [],
        })
    })
  })

  afterAll(database.close)

  it.each(ORDERED_SORTS)('lays its pages end to end as the whole listing in %s order', (sort) => {
    expect(pagedIds({ sort })).toEqual(wholeIds({ sort }))
  })

  it('counts the whole listing, the search included', () => {
    const page = (search: string) =>
      pages().mediaPage({
        libraryId: state.libraryId,
        sort: MEDIA_SORTS.title,
        search,
        seed: 0,
        offset: 0,
        limit: PAGE,
        account,
      })
    expect(page('').total).toBe(NAMES.length)
    expect(page('').items).toHaveLength(PAGE)
    expect(page('ie').total).toBe(wholeIds({ sort: MEDIA_SORTS.title, search: 'ie' }).length)
    expect(pagedIds({ sort: MEDIA_SORTS.title, search: 'ie' })).toEqual(
      wholeIds({ sort: MEDIA_SORTS.title, search: 'ie' }),
    )
  })

  it("deals a random order's pages from one deal, the same for the same seed", () => {
    const dealt = pagedIds({ sort: MEDIA_SORTS.random, seed: 7 })
    expect(dealt).toEqual(wholeIds({ sort: MEDIA_SORTS.random, seed: 7 }))
    expect(pagedIds({ sort: MEDIA_SORTS.random, seed: 7 })).toEqual(dealt)
    expect(pagedIds({ sort: MEDIA_SORTS.random, seed: 8 })).not.toEqual(dealt)
    expect(dealt.toSorted()).toEqual(wholeIds({ sort: MEDIA_SORTS.title }).toSorted())
  })

  it('answers a page past the end with nothing, and still the total', () => {
    expect(
      pages().mediaPage({
        libraryId: state.libraryId,
        sort: MEDIA_SORTS.added,
        search: '',
        seed: 0,
        offset: NAMES.length + 10,
        limit: PAGE,
        account,
      }),
    ).toEqual({ total: NAMES.length, items: [] })
  })

  it.each(SORTS)(
    'indexes the %s order with the strip the whole listing draws, each mark at its first card',
    (sort) => {
      const whole = media().list({ libraryId: state.libraryId, sort, account })
      const scale = jumpScale({ sort, files: whole, source: source() })
      if (scale === null) throw new Error('A sorted listing draws a strip')
      expect(
        pages().mediaIndex({
          libraryId: state.libraryId,
          sort,
          search: '',
          source: source(),
          account,
        }),
      ).toEqual({
        total: NAMES.length,
        jumps: jumpStripOf({ scale, order: whole.map(mediaEntryKey) }),
      })
    },
  )

  it('starts the title strip at the numbers, then each letter at its first title', () => {
    const index = pages().mediaIndex({
      libraryId: state.libraryId,
      sort: MEDIA_SORTS.title,
      search: '',
      source: source(),
      account,
    })
    const at = (label: string) => index.jumps?.marks.find((mark) => mark.label === label)?.at
    expect(at('#')).toBe(0)
    expect(at('A')).toBe(1)
    expect(at('V')).toBe(NAMES.length - 1)
    expect(at('Z')).toBeNull()
  })

  it('has no strip for a random order, only the count', () => {
    expect(
      pages().mediaIndex({
        libraryId: state.libraryId,
        sort: MEDIA_SORTS.random,
        search: 'o',
        source: source(),
        account,
      }),
    ).toEqual({ total: wholeIds({ sort: MEDIA_SORTS.title, search: 'o' }).length, jumps: null })
  })
})

type FetchedProps = Pick<FetchedItem, 'type' | 'tmdbId' | 'title' | 'number'>

const SHOW_NAMES = ['Wire', 'Andor', 'Severance', 'Bluey', 'Dark', 'Fargo', 'Lost'] as const

describe("a TV library's shows a page at a time", () => {
  const database = testDatabase('raven-show-pages-')
  const state: { libraryId: number; source: RatingSource | null } = { libraryId: 0, source: null }
  const media = () => repositories(database.get()).media
  const pages = () => listingPagesOf(database.get())
  const account = TEST_ACCOUNTS.a
  const source = (): RatingSource => {
    if (state.source === null) throw new Error('The library is not made yet')
    return state.source
  }

  type ListedProps = { sort: MediaSort; search?: string; seed?: number }

  const wholeIds = ({ sort, search = '', seed = 0 }: ListedProps): number[] =>
    media()
      .listShows({ libraryId: state.libraryId, sort, search, seed, account })
      .map((entry) => entry.show.id)

  const pagedIds = ({ sort, search = '', seed = 0 }: ListedProps): number[] => {
    const read = (offset: number) =>
      pages().showPage({
        libraryId: state.libraryId,
        sort,
        search,
        seed,
        offset,
        limit: 2,
        account,
      })
    return Array.from({ length: Math.ceil(read(0).total / 2) }, (_, at) => read(at * 2).shows)
      .flat()
      .map((entry) => entry.show.id)
  }

  beforeAll(async () => {
    await database.open()
    const library = new LibrariesRepository(database.get()).create({
      name: 'TV',
      paths: ['/tv'],
      settings: { kind: LIBRARY_KINDS.shows },
    })
    state.libraryId = library.id
    state.source = library.settings.ratingsSource
    const { metadata } = repositories(database.get())
    const index = new MediaIndex(database.get())
    const matched = database.get().db.prepare('UPDATE media SET match = ? WHERE id = ?')
    const fetched = (props: FetchedProps): FetchedItem => ({ ...BLANK_ITEM, ...props })
    SHOW_NAMES.forEach((title, at) => {
      const showId = metadata.save({
        item: fetched({ type: ITEM_TYPES.show, tmdbId: title, title, number: null }),
      })
      const seasonId = metadata.save({
        item: fetched({ type: ITEM_TYPES.season, tmdbId: `${title}-1`, title, number: 1 }),
        parentId: showId,
      })
      Array.from({ length: (at % 3) + 1 }, (_, episode) => episode + 1).forEach((episode) => {
        const episodeId = metadata.save({
          item: fetched({
            type: ITEM_TYPES.episode,
            tmdbId: `${title}-1-${episode}`,
            title: `Episode ${episode}`,
            number: episode,
          }),
          parentId: seasonId,
        })
        const id = index.insert({
          libraryId: library.id,
          kind: LIBRARY_KINDS.shows,
          file: { path: `/tv/${title} - S01E0${episode}.mkv`, root: '/tv', size: 100, mtimeMs: 1 },
        })
        index.saveProbe({
          id,
          probe: { ...PROBE, bitrate: (at + 1) * 1_000_000 },
          tracks: TRACKS,
          chapters: [],
        })
        metadata.link({ mediaIds: [id], itemIds: [episodeId] })
        matched.run(MATCH_STATES.matched, id)
      })
    })
    // A file no show was found for, which the index carries after the shows.
    index.insert({
      libraryId: library.id,
      kind: LIBRARY_KINDS.shows,
      file: { path: '/tv/Zebra Home Video.mkv', root: '/tv', size: 100, mtimeMs: 1 },
    })
  })

  afterAll(database.close)

  it.each(ORDERED_SORTS)('lays its pages end to end as the whole listing in %s order', (sort) => {
    expect(pagedIds({ sort })).toEqual(wholeIds({ sort }))
  })

  type MarkProps = { ids: readonly number[]; watched: boolean }

  type SeasonsProps = { offset?: number; limit?: number; search?: string }

  const seasons = ({ offset = 0, limit = 60, search = '' }: SeasonsProps = {}) =>
    pages().seasonPage({
      libraryId: state.libraryId,
      sort: MEDIA_SORTS.title,
      search,
      seed: 0,
      offset,
      limit,
      account,
    })

  it('lays the pages of its seasons end to end, each show in the order its shows are listed', () => {
    const { total } = seasons()
    expect(total).toBe(SHOW_NAMES.length)
    const paged = Array.from(
      { length: Math.ceil(total / 2) },
      (_, at) => seasons({ offset: at * 2, limit: 2 }).seasons,
    ).flat()
    expect(paged.map(({ show }) => show.id)).toEqual(wholeIds({ sort: MEDIA_SORTS.title }))
    expect(paged).toEqual(seasons().seasons)
  })

  it('says how many episodes of a season are on disk, and starts it at the first not watched', () => {
    const severance = () => {
      const [found] = seasons({ search: 'severance' }).seasons
      if (!found) throw new Error('Severance is not listed')
      return found
    }
    expect(severance()).toMatchObject({ season: 1, episodes: 3 })
    const episodesOf = media()
      .list({ libraryId: state.libraryId, search: 'severance', account })
      .map(({ id }) => id)
    const first = severance().next?.id
    expect(episodesOf).toContain(first)
    if (first === undefined) throw new Error('Nothing to play')
    const mark = ({ ids, watched }: MarkProps): void =>
      new WatchedRepository(database.get()).set({
        cards: ids.map((id) => ({ files: [{ id, duration: 60 }] })),
        watched,
        at: new Date(),
        account,
      })
    mark({ ids: [first], watched: true })
    expect(severance().next?.id).not.toBe(first)
    // Another account's marks are its own, though what the library holds is remembered for both.
    const [theirs] = pages().seasonPage({
      libraryId: state.libraryId,
      sort: MEDIA_SORTS.title,
      search: 'severance',
      seed: 0,
      offset: 0,
      limit: 60,
      account: TEST_ACCOUNTS.b,
    }).seasons
    expect(theirs?.next?.id).toBe(first)
    mark({ ids: episodesOf, watched: true })
    expect(severance().next?.id).toBe(first)
    mark({ ids: episodesOf, watched: false })
  })

  it('counts and plays the files matched to a season alone, as a daily show has, before its episodes', () => {
    const { db } = database.get()
    const files = media()
      .list({ libraryId: state.libraryId, search: 'severance', account })
      .map(({ id }) => id)
    const [before] = seasons({ search: 'severance' }).seasons
    const move = db.transaction(() => {
      files.slice(0, 2).forEach((id, at) => {
        db.prepare(
          `UPDATE media_items
              SET item_id = (SELECT parent_id FROM items WHERE id = item_id) WHERE media_id = ?`,
        ).run(id)
        db.prepare('UPDATE media SET title = ? WHERE id = ?').run(`Severance ${9 - at}`, id)
      })
      const [found] = seasons({ search: 'severance' }).seasons
      expect(found).toMatchObject({ season: 1, episodes: 3, show: before?.show })
      // By title, which runs against the order they were added in.
      expect(found?.next?.id).toBe(files[1])
      throw new Error('undone')
    })
    expect(move).toThrow('undone')
    expect(seasons({ search: 'severance' }).seasons).toEqual([before])
  })

  it('counts the shows a TV library holds, not its files', () => {
    expect(pages().countShows(state.libraryId)).toBe(SHOW_NAMES.length)
  })

  it('counts the shows, searched, and deals one random order across its pages', () => {
    expect(pagedIds({ sort: MEDIA_SORTS.title, search: 'r' })).toEqual(
      wholeIds({ sort: MEDIA_SORTS.title, search: 'r' }),
    )
    const dealt = pagedIds({ sort: MEDIA_SORTS.random, seed: 3 })
    expect(dealt).toEqual(wholeIds({ sort: MEDIA_SORTS.random, seed: 3 }))
    expect(dealt).toHaveLength(SHOW_NAMES.length)
  })

  it('deals a random order of its shows before it stops at the limit', () => {
    const listing = { libraryId: state.libraryId, sort: MEDIA_SORTS.random, seed: 3, account }
    const first = media().listShows({ ...listing, limit: 2 })
    expect(first.map((entry) => entry.show.id)).toEqual(
      wholeIds({ sort: MEDIA_SORTS.random, seed: 3 }).slice(0, 2),
    )
  })

  it.each([MEDIA_SORTS.title, MEDIA_SORTS.bitrateHigh])(
    'indexes the %s order over the shows, then the files no show was found for',
    (sort) => {
      const shows = media().listShows({ libraryId: state.libraryId, sort, account })
      const unmatched = media().listUnmatched({ libraryId: state.libraryId, account })
      const scale = jumpScale({ sort, files: unmatched, shows, source: source() })
      if (scale === null) throw new Error('A sorted listing draws a strip')
      const order = [
        ...shows.map((entry) => showEntryKey(entry.show)),
        ...unmatched.map(mediaEntryKey),
      ]
      const index = pages().showIndex({
        libraryId: state.libraryId,
        sort,
        search: '',
        source: source(),
        account,
      })
      expect(index).toEqual({
        total: SHOW_NAMES.length,
        jumps: jumpStripOf({ scale, order }),
        unmatched,
      })
    },
  )

  it("points the title strip's last letter past the shows, at the file no show was found for", () => {
    const index = pages().showIndex({
      libraryId: state.libraryId,
      sort: MEDIA_SORTS.title,
      search: '',
      source: source(),
      account,
    })
    expect(index.jumps?.marks.find((mark) => mark.label === 'Z')?.at).toBe(SHOW_NAMES.length)
    expect(index.unmatched.map((file) => file.title)).toEqual(['Zebra Home Video'])
  })

  it('has no strip for an order by when files changed, which shows do not have', () => {
    expect(
      pages().showIndex({
        libraryId: state.libraryId,
        sort: MEDIA_SORTS.changed,
        search: '',
        source: source(),
        account,
      }).jumps,
    ).toBeNull()
  })
})
