import { describe, expect, it } from 'bun:test'
import { ALBUM_TYPES, type AlbumSummary, MATCH_STATES, SORT_DIRECTIONS } from '@/contract'
import { ARTIST_ALBUM_SORT, albumOrderingOf, sortedAlbums } from '@/musicAlbumOrder'
import { MUSIC_DEFAULT_ORDERS, MUSIC_SORTS } from '@/musicListQuery'

const album = (over: Partial<AlbumSummary> & Pick<AlbumSummary, 'id'>): AlbumSummary => ({
  libraryId: 3,
  title: `Album ${over.id}`,
  sortTitle: `Album ${over.id}`,
  releaseDate: null,
  year: null,
  type: ALBUM_TYPES.album,
  artists: [{ id: 1, name: 'Conway the Machine' }],
  isCompilation: false,
  trackCount: 10,
  duration: 1800,
  coverVersion: null,
  match: MATCH_STATES.matched,
  addedAt: '2026-01-01T00:00:00Z',
  ...over,
})

const REJECT = album({ id: 1, sortTitle: 'Reject 2', year: 2015, releaseDate: '2015-10-31' })
const LULU = album({ id: 2, sortTitle: 'LULU', year: 2020, releaseDate: '2020-12-18' })
const KING = album({
  id: 3,
  sortTitle: 'From King to a GOD',
  year: 2020,
  releaseDate: '2020-09-11',
})
const UNDATED = album({ id: 4, sortTitle: 'Bootleg' })

const ALBUMS = [REJECT, UNDATED, KING, LULU]

const idsOf = (albums: readonly AlbumSummary[]): number[] => albums.map(({ id }) => id)

describe('sortedAlbums', () => {
  it('opens an artist with the latest released first, the undated last', () => {
    expect(ARTIST_ALBUM_SORT).toBe(MUSIC_SORTS.release)
    expect(idsOf(sortedAlbums({ albums: ALBUMS, sort: ARTIST_ALBUM_SORT }))).toEqual([2, 3, 1, 4])
  })

  it('runs a sort the other way when asked, the undated still last', () => {
    expect(
      idsOf(
        sortedAlbums({
          albums: ALBUMS,
          sort: MUSIC_SORTS.release,
          order: SORT_DIRECTIONS.ascending,
        }),
      ),
    ).toEqual([1, 3, 2, 4])
  })

  it('orders by title, and by year with a title to break a tie', () => {
    expect(idsOf(sortedAlbums({ albums: ALBUMS, sort: MUSIC_SORTS.title }))).toEqual([4, 3, 2, 1])
    expect(idsOf(sortedAlbums({ albums: ALBUMS, sort: MUSIC_SORTS.year }))).toEqual([1, 3, 2, 4])
  })

  it('orders by when each was added, played and changed, newest first, the never played last', () => {
    const albums = [
      album({ id: 1, addedAt: '2026-01-01T00:00:00Z', playedAt: null, modifiedAt: '2026-03-01' }),
      album({ id: 2, addedAt: '2026-02-01T00:00:00Z', playedAt: '2026-05-01', plays: 2 }),
      album({ id: 3, addedAt: '2026-03-01T00:00:00Z', playedAt: '2026-04-01', plays: 9 }),
    ]
    expect(idsOf(sortedAlbums({ albums, sort: MUSIC_SORTS.added }))).toEqual([3, 2, 1])
    expect(idsOf(sortedAlbums({ albums, sort: MUSIC_SORTS.played }))).toEqual([2, 3, 1])
    expect(idsOf(sortedAlbums({ albums, sort: MUSIC_SORTS.plays }))).toEqual([3, 2, 1])
    expect(idsOf(sortedAlbums({ albums, sort: MUSIC_SORTS.modified }))).toEqual([1, 2, 3])
  })

  it('orders by what the files take, the largest first, one of no known size last either way', () => {
    const albums = [
      album({ id: 1 }),
      album({ id: 2, size: 90_000_000 }),
      album({ id: 3, size: 1_200_000_000 }),
    ]
    expect(idsOf(sortedAlbums({ albums, sort: MUSIC_SORTS.size }))).toEqual([3, 2, 1])
    expect(
      idsOf(sortedAlbums({ albums, sort: MUSIC_SORTS.size, order: SORT_DIRECTIONS.ascending })),
    ).toEqual([2, 3, 1])
  })

  it('deals the same random order for the same seed, and leaves the list it was given alone', () => {
    const first = idsOf(sortedAlbums({ albums: ALBUMS, sort: MUSIC_SORTS.random, seed: 7 }))
    expect(idsOf(sortedAlbums({ albums: ALBUMS, sort: MUSIC_SORTS.random, seed: 7 }))).toEqual(
      first,
    )
    expect(first.toSorted()).toEqual([1, 2, 3, 4])
    expect(idsOf(ALBUMS)).toEqual([1, 4, 3, 2])
  })
})

describe('albumOrderingOf', () => {
  it('starts a sort the way it is most often wanted, and deals Randomly a seed', () => {
    expect(albumOrderingOf(MUSIC_SORTS.release)).toEqual({
      sort: MUSIC_SORTS.release,
      order: MUSIC_DEFAULT_ORDERS[MUSIC_SORTS.release],
      seed: 0,
    })
    expect(albumOrderingOf(MUSIC_SORTS.random).seed).toBeGreaterThanOrEqual(0)
  })
})
