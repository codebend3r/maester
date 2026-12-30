import { describe, expect, it } from 'bun:test'
import { type AlbumSummary, MATCH_STATES, SORT_DIRECTIONS } from '@/contract'
import type { MediaItem, ShowEntry } from '@/contract'
import { mediaEntryKey } from '@/entryKeys'
import {
  albumJumpScale,
  jumpScale,
  jumpScaleOf,
  jumpStripOf,
  mediaJumpEntry,
  niceStep,
  showJumpEntry,
} from '@/jumpScale'
import { MUSIC_SORTS } from '@/musicListQuery'
import { itemSummary, mediaItem, showEntry } from '@/test/fixtures'

// The strip's marks as `label` for the pressable ones and `(label)` for the rest.
const strip = (scale: ReturnType<typeof jumpScale>): string[] =>
  scale?.marks.map((mark) => (scale.entries.has(mark.key) ? mark.label : `(${mark.label})`)) ?? []

type UnderProps = {
  scale: ReturnType<typeof jumpScale>
  label: string
}

// The entries under the mark labelled `label`.
const under = ({ scale, label }: UnderProps): string[] => {
  const mark = scale?.marks.find((each) => each.label === label)
  return [...(scale?.entries.get(mark?.key ?? '') ?? [])]
}

const movie = (overrides: Partial<MediaItem>) => mediaItem({ item: null, ...overrides })

describe('niceStep', () => {
  it('climbs by one, two or five times a power of ten, cutting the span into at most so many steps', () => {
    expect(niceStep({ span: 70, most: 16 })).toBe(5)
    expect(niceStep({ span: 79, most: 16 })).toBe(5)
    expect(niceStep({ span: 300, most: 16 })).toBe(20)
    expect(niceStep({ span: 9, most: 16 })).toBe(1)
    expect(niceStep({ span: 1.4, most: 16 })).toBe(0.1)
    expect(niceStep({ span: 0, most: 16 })).toBe(1)
  })
})

describe('jumpScale', () => {
  it('runs the alphabet for titles, Z to A when the order is turned around', () => {
    const files = [movie({ id: 1, title: 'Heat' }), movie({ id: 2, title: '2012' })]
    const az = jumpScale({ sort: 'title', files, source: 'tmdb' })
    expect(az?.field).toBe('title')
    expect(az?.marks.map((mark) => mark.label).slice(0, 3)).toEqual(['#', 'A', 'B'])
    expect(under({ scale: az, label: 'H' })).toEqual([mediaEntryKey(files[0] ?? movie({}))])
    const za = jumpScale({ sort: 'title-desc', files, source: 'tmdb' })
    expect(za?.marks.map((mark) => mark.label).slice(0, 2)).toEqual(['Z', 'Y'])
    expect(za?.marks.at(-1)?.label).toBe('#')
  })

  it('steps bitrate in round Mb/s, highest first, the files not probed yet last', () => {
    const scale = jumpScale({
      sort: 'bitrate-high',
      files: [
        movie({ id: 1, bitrate: 75_700_000 }),
        movie({ id: 2, bitrate: 71_500_000 }),
        movie({ id: 3, bitrate: 12_000_000 }),
        movie({ id: 4, bitrate: null }),
      ],
      source: 'tmdb',
    })
    expect(scale?.field).toBe('bitrate')
    expect(scale?.unit).toBe('Mb/s')
    expect(strip(scale)).toEqual([
      '75',
      '70',
      '(65)',
      '(60)',
      '(55)',
      '(50)',
      '(45)',
      '(40)',
      '(35)',
      '(30)',
      '(25)',
      '(20)',
      '(15)',
      '10',
      '?',
    ])
    expect(scale?.marks[0]?.name).toBe('75 to 80 Mb/s')
    expect(under({ scale, label: '?' })).toEqual(['media:4'])
  })

  it('steps size in round GB, smallest first when turned around', () => {
    const scale = jumpScale({
      sort: 'smallest',
      files: [movie({ id: 1, size: 12_400_000_000 }), movie({ id: 2, size: 61_000_000_000 })],
      source: 'tmdb',
    })
    expect(scale?.unit).toBe('GB')
    expect(strip(scale)).toEqual([
      '10',
      '(15)',
      '(20)',
      '(25)',
      '(30)',
      '(35)',
      '(40)',
      '(45)',
      '(50)',
      '(55)',
      '60',
    ])
  })

  it('reads a fine step without trailing zeros', () => {
    const scale = jumpScale({
      sort: 'smallest',
      files: [movie({ id: 1, size: 2_500_000_000 }), movie({ id: 2, size: 9_100_000_000 })],
      source: 'tmdb',
    })
    expect(strip(scale).slice(0, 3)).toEqual(['2.5', '(3)', '(3.5)'])
  })

  it('names resolutions, the most first', () => {
    const scale = jumpScale({
      sort: 'resolution-high',
      files: [
        movie({ id: 1, width: 3840, height: 2160 }),
        movie({ id: 2, width: 1280, height: 720 }),
      ],
      source: 'tmdb',
    })
    expect(strip(scale)).toEqual(['(8K)', '4K', '(1080)', '720', '(480)', '(320)', '(SD)'])
    expect(scale?.marks[2]?.name).toBe('1080p')
  })

  it('runs months under ten years of releases and years from ten on, never the two together', () => {
    const out = (days: string[]) =>
      days.map((released, id) => movie({ id, item: itemSummary({ id: id + 100, released }) }))
    const months = jumpScale({
      sort: 'year-old',
      files: out(['2016-10-04', '2016-12-25', '2017-01-02']),
      source: 'tmdb',
    })
    expect(strip(months)).toEqual(['Oct 2016', '(Nov 2016)', 'Dec 2016', 'Jan 2017'])
    const almostTen = jumpScale({
      sort: 'year-old',
      files: out(['2016-10-04', '2026-10-03']),
      source: 'tmdb',
    })
    expect(strip(almostTen).filter((label) => !/^\(?[A-Z][a-z]{2} \d{4}\)?$/u.test(label))).toEqual(
      [],
    )
    const ten = jumpScale({
      sort: 'year-new',
      files: out(['2016-10-04', '2026-10-04']),
      source: 'tmdb',
    })
    expect(strip(ten).at(0)).toBe('2026')
    expect(strip(ten).at(-1)).toBe('2016')
    expect(strip(ten).filter((label) => !/^\(?\d{4}\)?$/u.test(label))).toEqual([])
  })

  it('files a title of which only the year is known at the start of it, as the server sorts it', () => {
    const files = [
      movie({ id: 1, item: itemSummary({ id: 101, year: 2024, released: null }) }),
      movie({ id: 2, item: itemSummary({ id: 102, year: 2024, released: '2024-03-08' }) }),
    ]
    const scale = jumpScale({ sort: 'year-new', files, source: 'tmdb' })
    expect(strip(scale)).toEqual(['Mar 2024', '(Feb 2024)', 'Jan 2024'])
    expect(under({ scale, label: 'Jan 2024' })).toEqual(['media:1'])
  })

  it("steps scores by whole points, written the way the library's source writes them", () => {
    type RatedProps = { value: number; id: number }

    const rated = ({ value, id }: RatedProps) =>
      movie({
        id,
        item: itemSummary({
          id: id + 100,
          ratings: [
            { source: 'imdb', kind: 'audience', value, votes: null },
            { source: 'letterboxd', kind: 'critic', value, votes: null },
          ],
        }),
      })
    const files = [rated({ value: 8.6, id: 1 }), rated({ value: 6.4, id: 2 })]
    const imdb = jumpScale({ sort: 'rating-high', files, source: 'imdb' })
    expect(strip(imdb)).toEqual(['8', '(7)', '6'])
    expect(imdb?.unit).toBeNull()
    const letterboxd = jumpScale({ sort: 'rating-high', files, source: 'letterboxd' })
    expect(letterboxd?.unit).toBeNull()
    expect(strip(letterboxd)).toEqual(['4.0', '(3.5)', '3.0'])
    expect(letterboxd?.marks[0]?.name).toBe('4.0 to 4.4')
    expect(imdb?.marks[0]?.name).toBe('8 to 8.9')
  })

  it('names the month and its year while arrivals span under ten years', () => {
    const came = (dates: string[]) => dates.map((addedAt, id) => movie({ id, addedAt }))
    const months = jumpScale({
      sort: 'added',
      files: came(['2026-10-03T12:00:00Z', '2026-08-20T12:00:00Z']),
      source: 'tmdb',
    })
    expect(strip(months)).toEqual(['Oct 2026', '(Sep 2026)', 'Aug 2026'])
    expect(months?.marks[0]?.name).toBe('October 2026')
  })

  it('folds the months with the fewest titles into the one before until the dates fit the screen', () => {
    // Five years of months, one title in each, but none in every June and three in the third month.
    const files = Array.from({ length: 60 }, (_, at) => at).flatMap((at) => {
      const month = `${2020 + Math.floor(at / 12)}-${String((at % 12) + 1).padStart(2, '0')}`
      const count = at === 2 ? 3 : Number(at % 12 !== 5)
      return Array.from({ length: count }, (__, copy) =>
        movie({ id: at * 10 + copy, addedAt: `${month}-1${copy}T12:00:00Z` }),
      )
    })
    const scale = jumpScale({ sort: 'added', files, source: 'tmdb' })
    const labels = strip(scale)
    expect(labels).toHaveLength(26)
    expect([labels.at(0), labels.at(-1)]).toEqual(['Dec 2024', 'Jan 2020'])
    expect(labels).toContain('Mar 2020')
    expect(labels.filter((label) => label.startsWith('(') || label.startsWith('Jun'))).toEqual([])
    // Every title is still under a mark, the folded ones under the month listed before theirs.
    const held = [...(scale?.entries.values() ?? [])].flatMap((keys) => [...keys])
    expect(held.toSorted()).toEqual(files.map(mediaEntryKey).toSorted())
    // The folds spread along the strip rather than bunch at one end.
    const sizes = [...(scale?.entries.values() ?? [])].map((keys) => keys.size)
    expect(Math.max(...sizes)).toBeLessThanOrEqual(4)
  })

  it('folds a long run of years the same way, the first and the last kept', () => {
    const files = Array.from({ length: 90 }, (_, at) =>
      movie({ id: at, item: itemSummary({ id: at + 100, released: `${1935 + at}-05-01` }) }),
    )
    const labels = strip(jumpScale({ sort: 'year-new', files, source: 'tmdb' }))
    expect(labels).toHaveLength(26)
    expect([labels.at(0), labels.at(-1)]).toEqual(['2024', '1935'])
  })

  it('has no strip for a random order, nor for values no file has yet', () => {
    const files = [movie({ id: 1, bitrate: null })]
    expect(jumpScale({ sort: 'random', files, source: 'tmdb' })).toBeNull()
    expect(jumpScale({ sort: 'bitrate-high', files, source: 'tmdb' })).toBeNull()
  })

  it("steps a TV library's bitrate every 5 Mb/s, its shows by their files' mean bitrate", () => {
    const shows: ShowEntry[] = [
      {
        ...showEntry(),
        show: itemSummary({ id: 9, type: 'show', title: 'The Wire' }),
        bitrate: 3_200_000,
      },
      {
        ...showEntry(),
        show: itemSummary({ id: 8, type: 'show', title: 'Severance' }),
        bitrate: 17_900_000,
      },
    ]
    const scale = jumpScale({ sort: 'bitrate-high', files: [], shows, source: 'tmdb' })
    expect(scale?.field).toBe('bitrate')
    expect(strip(scale)).toEqual(['15', '(10)', '(5)', '0'])
    expect(under({ scale, label: '0' })).toEqual(['show:9'])
  })

  it("lays a TV library's release order along its newest episodes' months, and first aired along the shows' own", () => {
    const shows: ShowEntry[] = [
      {
        ...showEntry(),
        show: itemSummary({
          id: 9,
          type: 'show',
          title: 'Severance',
          year: 2022,
          released: '2022-02-18',
        }),
        latestAired: '2025-01-17',
      },
      {
        ...showEntry(),
        show: itemSummary({
          id: 8,
          type: 'show',
          title: 'Frieren',
          year: 2023,
          released: '2023-09-29',
        }),
        latestAired: '2024-03-22',
      },
    ]
    const released = jumpScale({ sort: 'year-new', files: [], shows, source: 'tmdb' })
    expect(under({ scale: released, label: 'Jan 2025' })).toEqual(['show:9'])
    const first = jumpScale({ sort: 'first-aired-new', files: [], shows, source: 'tmdb' })
    expect(first?.field).toBe('firstAired')
    expect(under({ scale: first, label: 'Feb 2022' })).toEqual(['show:9'])
    expect(under({ scale: first, label: 'Sep 2023' })).toEqual(['show:8'])
  })

  it("has no strip for a TV library's order by when files changed, which its shows do not have", () => {
    const show = { ...showEntry(), show: itemSummary({ id: 9, type: 'show', title: 'The Wire' }) }
    const files = [movie({ id: 1, changedAt: '2026-10-03T12:00:00Z' })]
    expect(jumpScale({ sort: 'changed', files, shows: [show], source: 'tmdb' })).toBeNull()
    expect(
      under({
        scale: jumpScale({ sort: 'title', files, shows: [show], source: 'tmdb' }),
        label: 'W',
      }),
    ).toEqual(['show:9'])
  })

  it('reads months in UTC, as the grouped view buckets them', () => {
    const scale = jumpScale({
      sort: 'oldest',
      files: [
        movie({ id: 1, addedAt: '2026-08-31T23:30:00Z' }),
        movie({ id: 2, addedAt: '2026-09-01T00:30:00Z' }),
      ],
      source: 'tmdb',
    })
    expect(strip(scale)).toHaveLength(2)
    expect(strip(scale).filter((label) => !label.startsWith('('))).toHaveLength(2)
  })
})

type AlbumOverrides = Partial<AlbumSummary> & { artist?: string }

const albumOf = ({ artist = 'Radiohead', ...overrides }: AlbumOverrides): AlbumSummary => ({
  id: 1,
  libraryId: 1,
  title: 'Kid A',
  sortTitle: 'Kid A',
  year: 2000,
  releaseDate: null,
  type: 'album',
  artists: [{ id: 1, name: artist }],
  isCompilation: false,
  trackCount: 10,
  duration: 3000,
  coverVersion: null,
  match: MATCH_STATES.matched,
  addedAt: '2026-10-01T00:00:00Z',
  ...overrides,
})

const THIS_YEAR = 2026

describe('albumJumpScale', () => {
  const albums = [
    albumOf({ id: 1, sortTitle: 'Kid A', artist: 'The Beatles', year: 1969 }),
    albumOf({ id: 2, sortTitle: 'Abbey Road', artist: 'Zappa', year: 2001 }),
  ]

  it('jumps by the first artist under an artist sort, not by the title', () => {
    const scale = albumJumpScale({
      sort: MUSIC_SORTS.artist,
      direction: SORT_DIRECTIONS.ascending,
      albums,
      thisYear: THIS_YEAR,
    })
    expect(under({ scale, label: 'B' })).toEqual(['album:1'])
    expect(under({ scale, label: 'Z' })).toEqual(['album:2'])
    expect(under({ scale, label: 'K' })).toEqual([])
  })

  it('jumps by title letter under a title sort, reversed when descending', () => {
    const scale = albumJumpScale({
      sort: MUSIC_SORTS.title,
      direction: SORT_DIRECTIONS.descending,
      albums,
      thisYear: THIS_YEAR,
    })
    expect(under({ scale, label: 'A' })).toEqual(['album:2'])
    expect(scale?.marks[0]?.label).toBe('Z')
  })

  it('jumps by runs of whole years under a year sort, counted back from this year', () => {
    const scale = albumJumpScale({
      sort: MUSIC_SORTS.year,
      direction: SORT_DIRECTIONS.descending,
      albums,
      thisYear: THIS_YEAR,
    })
    // 1969 to 2026 is 57 years: five-year runs, each named by its newest year.
    expect(strip(scale)).toEqual([
      '(2026)',
      '(2021)',
      '(2016)',
      '(2011)',
      '(2006)',
      '2001',
      '(1996)',
      '(1991)',
      '(1986)',
      '(1981)',
      '(1976)',
      '1971',
    ])
    expect(under({ scale, label: '1971' })).toEqual(['album:1'])
    expect(scale?.marks.find((mark) => mark.label === '1971')?.name).toBe('1967 to 1971')
  })

  it('starts the strip on this year, one year a mark, when the albums span a few', () => {
    const scale = albumJumpScale({
      sort: MUSIC_SORTS.release,
      direction: SORT_DIRECTIONS.descending,
      albums: [
        albumOf({ id: 1, year: 2024 }),
        albumOf({ id: 2, year: 2025, releaseDate: '2025-08-21' }),
      ],
      thisYear: THIS_YEAR,
    })
    expect(strip(scale)).toEqual(['(2026)', '2025', '2024'])
  })

  it('puts a year no release can have under not known, without stretching the strip', () => {
    const scale = albumJumpScale({
      sort: MUSIC_SORTS.release,
      direction: SORT_DIRECTIONS.descending,
      albums: [albumOf({ id: 1, year: 6 }), albumOf({ id: 2, releaseDate: '2026-10-16' })],
      thisYear: THIS_YEAR,
    })
    expect(strip(scale)).toEqual(['2026', '?'])
    expect(under({ scale, label: '?' })).toEqual(['album:1'])
  })

  it('runs oldest first when ascending, ending on this year', () => {
    const scale = albumJumpScale({
      sort: MUSIC_SORTS.year,
      direction: SORT_DIRECTIONS.ascending,
      albums: [albumOf({ id: 1, year: 2024 })],
      thisYear: THIS_YEAR,
    })
    expect(strip(scale)).toEqual(['2024', '(2025)', '(2026)'])
  })

  it("has no strip for plays, a random order or the files' size", () => {
    const input = { direction: SORT_DIRECTIONS.ascending, albums, thisYear: THIS_YEAR }
    expect(albumJumpScale({ ...input, sort: MUSIC_SORTS.random })).toBeNull()
    expect(albumJumpScale({ ...input, sort: MUSIC_SORTS.plays })).toBeNull()
    expect(albumJumpScale({ ...input, sort: MUSIC_SORTS.played })).toBeNull()
    expect(albumJumpScale({ ...input, sort: MUSIC_SORTS.size })).toBeNull()
  })
})

describe('jumpScaleOf', () => {
  it("draws the strip `jumpScale` draws from a listing's sort keys alone", () => {
    const files = [
      movie({ id: 1, title: 'Heat', bitrate: 9_000_000 }),
      mediaItem({ id: 2, title: 'file', item: itemSummary({ title: 'The Matrix', year: 1999 }) }),
    ]
    const entries = files.map((media) =>
      mediaJumpEntry({
        ...media,
        key: mediaEntryKey(media),
        item: media.item && {
          title: media.item.title,
          year: media.item.year,
          released: media.item.released,
          score: null,
        },
      }),
    )
    expect(jumpScaleOf({ sort: 'title', entries, hasShows: false, source: 'tmdb' })).toEqual(
      jumpScale({ sort: 'title', files, source: 'tmdb' }),
    )
    expect(jumpScaleOf({ sort: 'random', entries, hasShows: false, source: 'tmdb' })).toBeNull()
  })

  it("has none for shows sorted by when files changed, and reads a show's release off its newest episode", () => {
    const show = showJumpEntry({
      key: 'show:1',
      title: 'The Wire',
      year: 2002,
      released: '2002-06-02',
      latestAired: '2008-03-09',
      bitrate: null,
      addedAt: '2026-01-01T00:00:00.000Z',
      score: null,
    })
    expect(show).toMatchObject({
      letter: 'W',
      released: '2008-03-09',
      firstAired: '2002-06-02',
    })
    expect(
      jumpScaleOf({ sort: 'changed', entries: [show], hasShows: true, source: 'tmdb' }),
    ).toBeNull()
  })
})

describe('jumpStripOf', () => {
  it('places each mark at the first entry under it in the listing, and none where no entry is', () => {
    const files = [
      movie({ id: 1, title: 'Alien' }),
      movie({ id: 2, title: 'Brazil' }),
      movie({ id: 3, title: 'Aliens' }),
    ]
    const scale = jumpScale({ sort: 'title', files, source: 'tmdb' })
    if (scale === null) throw new Error('A title order draws a strip')
    const placed = jumpStripOf({ scale, order: ['media:2', 'media:3', 'media:1'] })
    const at = (label: string) => placed.marks.find((mark) => mark.label === label)?.at
    expect(placed).toMatchObject({ field: 'title', unit: null })
    expect([at('A'), at('B'), at('C')]).toEqual([1, 0, null])
  })
})
