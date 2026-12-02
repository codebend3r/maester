import {
  ARTIST_ALBUM_SORT,
  type AlbumSummary,
  type Artist,
  type ArtistDetails,
  MUSIC_SORTS,
  type MusicSort,
  artistNames,
  randomMusicSeed,
  sortedAlbums as ravenSortedAlbums,
} from '@raven/core'

import { RECENT_SORTS, type RecentSort, isRecentSort } from '@/prefs'

/**
 * The order Albums or Songs is in: one of raven's music sorts, the same list in the same order
 * with the same words (core's `MUSIC_SORT_LABELS`), and the seed a random order is dealt by.
 */
export type ListOrder = { sort: MusicSort; seed: number }

// Where Albums and Songs start: by title.
export const FIRST_LIST_ORDER = { sort: MUSIC_SORTS.title, seed: 0 } as const satisfies ListOrder

// The order a sort picked from the sheet gives, a random one dealt anew each pick.
export const listOrderOf = (sort: MusicSort): ListOrder => ({ sort, seed: randomMusicSeed() })

// Where an artist's albums and the albums they appear on start: the latest released first.
export const FIRST_ARTIST_ORDER = {
  sort: ARTIST_ALBUM_SORT,
  seed: 0,
} as const satisfies ListOrder

type SortedAlbumsProps = { albums: readonly AlbumSummary[]; order: ListOrder }

// The albums in the order `order` names, a new list each time, by raven's own sorter.
export const sortedAlbums = ({ albums, order }: SortedAlbumsProps): AlbumSummary[] =>
  ravenSortedAlbums({ albums, ...order })

type ArtistAlbumsProps = { details: Pick<ArtistDetails, 'albums' | 'appearsOn'>; order: ListOrder }

// An artist's albums and the albums they appear on, both in the one order their page is in.
export const artistAlbumsOf = ({ details: { albums, appearsOn }, order }: ArtistAlbumsProps) => ({
  albums: sortedAlbums({ albums, order }),
  appearsOn: sortedAlbums({ albums: appearsOn, order }),
})

type MatchingAlbumsProps = { albums: readonly AlbumSummary[]; query: string }

// The albums whose title or artists hold `query`, ignoring case; every album for none.
export const matchingAlbums = ({ albums, query }: MatchingAlbumsProps): readonly AlbumSummary[] => {
  const needle = query.toLocaleLowerCase()
  if (needle === '') return albums
  return albums.filter(
    (album) =>
      album.title.toLocaleLowerCase().includes(needle) ||
      artistNames(album).toLocaleLowerCase().includes(needle),
  )
}

type MatchingArtistsProps = { artists: readonly Artist[]; query: string }

// The artists whose name holds `query`, ignoring case; every artist for none.
export const matchingArtists = ({ artists, query }: MatchingArtistsProps): readonly Artist[] => {
  const needle = query.toLocaleLowerCase()
  if (needle === '') return artists
  return artists.filter((artist) => artist.name.toLocaleLowerCase().includes(needle))
}

// The server's sort for each, which lists a library's albums in that order.
export const RECENT_SERVER_SORTS = {
  [RECENT_SORTS.added]: MUSIC_SORTS.added,
  [RECENT_SORTS.release]: MUSIC_SORTS.release,
} as const satisfies Record<RecentSort, MusicSort>

type RecentAlbumsProps = { albums: readonly AlbumSummary[]; sort: RecentSort; limit: number }

// The newest `limit` of several libraries' newest albums by `sort`, newest first, as Albums orders them.
export const recentAlbums = ({ albums, sort, limit }: RecentAlbumsProps): AlbumSummary[] =>
  sortedAlbums({ albums, order: { sort: RECENT_SERVER_SORTS[sort], seed: 0 } }).slice(0, limit)

// The query parameter Home's See all names its order in, so Albums opens in the same order.
export const ALBUMS_ORDER_PARAM = 'sort'

// The order Albums opens in: Home's, when See all named one, else by title.
export const openingAlbumsOrderOf = (sort: unknown): ListOrder =>
  isRecentSort(sort) ? { sort: RECENT_SERVER_SORTS[sort], seed: 0 } : FIRST_LIST_ORDER
