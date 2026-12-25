import { describe, expect, it } from 'bun:test'
import { ALBUM_TYPES, type AlbumSummary, MATCH_STATES } from '@/contract'
import { DATE_FORMATS } from '@/dateFormats'
import {
  EARLIEST_RELEASE_YEAR,
  albumCardDetail,
  albumDateLabel,
  formatReleaseDate,
  releaseDateOf,
  releaseYearOf,
} from '@/musicDates'
import { MUSIC_SORTS } from '@/musicListQuery'

describe('music release dates', () => {
  it('keeps the actual precision and rejects invalid calendar dates', () => {
    expect(releaseDateOf(' 1997-05-21 ')).toBe('1997-05-21')
    expect(releaseDateOf('1997-05')).toBe('1997-05')
    expect(releaseDateOf('1997')).toBe('1997')
    expect(releaseDateOf('2024-02-29')).toBe('2024-02-29')
    ;['2023-02-29', '1997-13', '1997-04-31', 'unknown', '', '1997-00-01'].forEach((date) =>
      expect(releaseDateOf(date)).toBeNull(),
    )
    expect(releaseDateOf(null)).toBeNull()
  })

  it('formats dates without inventing a day or shifting time zones', () => {
    expect(formatReleaseDate('1997-05-21')).toBe('May 21, 1997')
    expect(formatReleaseDate('1997-05')).toBe('May 1997')
    expect(formatReleaseDate('1997')).toBe('1997')
    expect(albumDateLabel({ releaseDate: null, year: 1997 })).toBe('1997')
    expect(albumDateLabel({ releaseDate: null, year: null })).toBeNull()
  })

  it('keeps only years a release can have, from the phonograph to next year', () => {
    const nextYear = new Date().getUTCFullYear() + 1
    expect(releaseYearOf(1997)).toBe(1997)
    expect(releaseYearOf(EARLIEST_RELEASE_YEAR)).toBe(EARLIEST_RELEASE_YEAR)
    expect(releaseYearOf(nextYear)).toBe(nextYear)
    ;[6, 1876, nextYear + 1, 1997.5, '1997', null].forEach((year) =>
      expect(releaseYearOf(year)).toBeNull(),
    )
  })

  it('drops a release date or a year no release can have, so a tag of 6 shows nothing', () => {
    expect(releaseDateOf('0006')).toBeNull()
    expect(releaseDateOf('1066-10-14')).toBeNull()
    expect(albumDateLabel({ releaseDate: null, year: 6 })).toBeNull()
  })

  it('writes an album date the way the account does when told how', () => {
    const lulu = { releaseDate: '2020-12-18', year: 2020 }
    expect(albumDateLabel(lulu)).toBe('December 18, 2020')
    expect(albumDateLabel({ ...lulu, format: DATE_FORMATS.monthFirst })).toBe('Dec 18, 2020')
    expect(albumDateLabel({ ...lulu, format: DATE_FORMATS.dayFirst })).toBe('18 Dec 2020')
    expect(albumDateLabel({ releaseDate: null, year: 2020, format: DATE_FORMATS.dayFirst })).toBe(
      '2020',
    )
  })
})

describe('albumCardDetail', () => {
  const added = new Date(2026, 6, 3, 20, 50).toISOString()
  const played = new Date(2026, 10, 30, 9, 0).toISOString()
  const changed = new Date(2026, 7, 14, 12, 0).toISOString()
  const album: AlbumSummary = {
    id: 270,
    libraryId: 19,
    title: 'LULU',
    sortTitle: 'LULU',
    releaseDate: '2020-12-18',
    year: 2020,
    type: ALBUM_TYPES.album,
    artists: [{ id: 261, name: 'Conway the Machine' }],
    isCompilation: false,
    trackCount: 7,
    duration: 1300,
    coverVersion: null,
    match: MATCH_STATES.matched,
    addedAt: added,
    modifiedAt: changed,
    playedAt: played,
  }
  const format = DATE_FORMATS.monthFirst

  it('shows the date its list is sorted by, and nothing but the date', () => {
    expect(albumCardDetail({ album, sort: MUSIC_SORTS.release, format })).toBe('Dec 18, 2020')
    expect(albumCardDetail({ album, sort: MUSIC_SORTS.added, format })).toBe('Jul 3, 2026')
    expect(albumCardDetail({ album, sort: MUSIC_SORTS.played, format })).toBe('Nov 30, 2026')
    expect(albumCardDetail({ album, sort: MUSIC_SORTS.modified, format })).toBe('Aug 14, 2026')
    expect(albumCardDetail({ album, sort: MUSIC_SORTS.added, format: DATE_FORMATS.dayFirst })).toBe(
      '3 Jul 2026',
    )
  })

  it('shows what its files take under File Size, and nothing where the server says no size', () => {
    const sized = { ...album, size: 1_200_000_000 }
    expect(albumCardDetail({ album: sized, sort: MUSIC_SORTS.size, format })).toBe('1.2 GB')
    expect(albumCardDetail({ album, sort: MUSIC_SORTS.size, format })).toBeNull()
  })

  it('shows when it came out in an order that is no date, and nothing for one never played', () => {
    const others = [MUSIC_SORTS.title, MUSIC_SORTS.artist, MUSIC_SORTS.year, MUSIC_SORTS.plays]
    others.forEach((sort) => expect(albumCardDetail({ album, sort, format })).toBe('Dec 18, 2020'))
    expect(
      albumCardDetail({ album: { ...album, playedAt: null }, sort: MUSIC_SORTS.played, format }),
    ).toBeNull()
  })
})
