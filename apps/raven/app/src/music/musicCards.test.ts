import { describe, expect, it } from 'bun:test'
import {
  type AlbumSummary,
  DATE_FORMATS,
  MUSIC_SORTS,
  type MusicSort,
  createApiClient,
} from '@raven/core'

import {
  albumCard,
  albumSectionsOf,
  artistCard,
  artistListSectionsOf,
  playlistCard,
  playlistSectionsOf,
  artistSectionsOf,
  trackCoverOf,
} from '@/music/musicCards'
import { CARD_SHAPES } from '@/queries/cards'
import { ROUTE_TARGETS } from '@/routes'
import { AIRBAG, MIXTAPE, PORTISHEAD, RADIOHEAD } from '@/test/musicServer'

const api = createApiClient({ fetch: () => new Promise(() => undefined) })
const headersFor = () => ({ cookie: 'raven_unlock=1' })
// What every card here is drawn with unless a test says otherwise: a list by release, month first.
const drawn = { api, headersFor, sort: MUSIC_SORTS.release, format: DATE_FORMATS.monthFirst }

const ALBUM: AlbumSummary = {
  id: 7,
  libraryId: 1,
  title: 'OK Computer',
  sortTitle: 'OK Computer',
  releaseDate: null,
  year: 1997,
  type: 'album',
  artists: [
    { id: 1, name: 'Radiohead' },
    { id: 2, name: 'Guest' },
  ],
  isCompilation: false,
  trackCount: 12,
  duration: 3200,
  coverVersion: 'v1',
  addedAt: '2026-01-01T00:00:00Z',
  match: 'matched',
}

describe('musicCards', () => {
  it('draws an album as its cover under its artists and release date, opening its page', () => {
    const card = albumCard({ ...drawn, album: ALBUM })
    expect(card).toMatchObject({
      key: 'album:7',
      title: 'OK Computer',
      line: 'Radiohead, Guest · 1997',
      shape: CARD_SHAPES.square,
      target: { kind: ROUTE_TARGETS.album, albumId: 7 },
    })
    expect(card.picture?.headers ?? null).toEqual({ cookie: 'raven_unlock=1' })
  })

  it('draws the date or the size its list is sorted by, and the release date in every other order', () => {
    const album = {
      ...ALBUM,
      releaseDate: '1997-05-21',
      addedAt: '2026-01-02T12:00:00',
      playedAt: '2026-03-04T12:00:00',
      modifiedAt: '2026-05-06T12:00:00',
      size: 318_400_000,
    }
    const lineIn = (sort: MusicSort) => albumCard({ ...drawn, album, sort }).line
    expect(Object.values(MUSIC_SORTS).map((sort) => [sort, lineIn(sort)])).toEqual([
      [MUSIC_SORTS.title, 'Radiohead, Guest · May 21, 1997'],
      [MUSIC_SORTS.artist, 'Radiohead, Guest · May 21, 1997'],
      [MUSIC_SORTS.year, 'Radiohead, Guest · May 21, 1997'],
      [MUSIC_SORTS.added, 'Radiohead, Guest · Jan 2, 2026'],
      [MUSIC_SORTS.release, 'Radiohead, Guest · May 21, 1997'],
      [MUSIC_SORTS.played, 'Radiohead, Guest · Mar 4, 2026'],
      [MUSIC_SORTS.plays, 'Radiohead, Guest · May 21, 1997'],
      [MUSIC_SORTS.random, 'Radiohead, Guest · May 21, 1997'],
      [MUSIC_SORTS.modified, 'Radiohead, Guest · May 6, 2026'],
      [MUSIC_SORTS.size, 'Radiohead, Guest · 318.4 MB'],
    ])
  })

  it("writes the date the account's way, day first where it chose that", () => {
    const album = { ...ALBUM, releaseDate: '1997-05-21', addedAt: '2026-01-02T12:00:00' }
    const lineIn = (sort: MusicSort) =>
      albumCard({ ...drawn, album, sort, format: DATE_FORMATS.dayFirst }).line
    expect(lineIn(MUSIC_SORTS.release)).toBe('Radiohead, Guest · 21 May 1997')
    expect(lineIn(MUSIC_SORTS.added)).toBe('Radiohead, Guest · 2 Jan 2026')
  })

  it('leaves the date off an album never played while its list is sorted by last played', () => {
    expect(albumCard({ ...drawn, album: ALBUM, sort: MUSIC_SORTS.played }).line).toBe(
      'Radiohead, Guest',
    )
  })

  it('draws an album with no cover with no picture', () => {
    expect(albumCard({ ...drawn, album: { ...ALBUM, coverVersion: null } }).picture).toBeNull()
  })

  it('lays a library out as one open run of albums, and none when it has none', () => {
    const [section] = albumSectionsOf({ ...drawn, albums: [ALBUM] })
    expect(section?.title ?? null).toBeNull()
    expect(section?.cards.map((card) => card.key) ?? null).toEqual(['album:7'])
    expect(albumSectionsOf({ ...drawn, albums: [] })).toEqual([])
  })

  it('lays an artist out as their albums open, then the albums they appear on as a bucket', () => {
    const sections = artistSectionsOf({
      ...drawn,
      albums: [ALBUM],
      appearsOn: [{ ...ALBUM, id: 8 }],
    })
    expect(sections.map(({ title, count }) => [title, count])).toEqual([
      [null, null],
      ['Appears on', '1'],
    ])
    expect(artistSectionsOf({ ...drawn, albums: [ALBUM], appearsOn: [] })).toHaveLength(1)
  })

  it('draws an artist as a row of their name and how much of the library is theirs', () => {
    expect(artistCard({ artist: RADIOHEAD })).toMatchObject({
      key: 'artist:1',
      title: 'Radiohead',
      line: '1 album · 3 tracks',
      picture: null,
      target: { kind: ROUTE_TARGETS.artist, artistId: 1 },
    })
    expect(artistCard({ artist: PORTISHEAD }).line).toBe('2 albums · 1 track')
  })

  it('lays the artists out as one run of rows, and none when there are none', () => {
    const [section] = artistListSectionsOf([PORTISHEAD, RADIOHEAD])
    expect(section?.cards.map((card) => card.key) ?? null).toEqual(['artist:2', 'artist:1'])
    expect(artistListSectionsOf([])).toEqual([])
  })

  it("draws a track's album cover with the server's cookies, and none while it has none", () => {
    expect(trackCoverOf({ api, headersFor, track: AIRBAG })).toBeNull()
    const cover = trackCoverOf({
      api,
      headersFor,
      track: { ...AIRBAG, album: { ...AIRBAG.album, coverVersion: 'v1' } },
    })
    expect(cover?.headers ?? null).toEqual({ cookie: 'raven_unlock=1' })
  })

  it('draws a playlist as a row of its name and facts, opening its page', () => {
    expect(playlistCard({ playlist: MIXTAPE })).toMatchObject({
      key: 'playlist:4',
      title: 'Mixtape',
      line: '3 tracks · 15 min',
      picture: null,
      target: { kind: ROUTE_TARGETS.playlist, playlistId: 4 },
    })
    expect(playlistSectionsOf([MIXTAPE])[0]?.cards ?? null).toHaveLength(1)
    expect(playlistSectionsOf([])).toEqual([])
  })
})
