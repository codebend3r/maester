import { SHELF_ORDERS, type ShelfOrder } from '@/contract/home'
import type { AlbumSummary } from '@/contract/music'
import { SORT_DIRECTIONS, type SortDirection } from '@/contract/sorting'
import {
  MUSIC_DEFAULT_ORDERS,
  MUSIC_SORTS,
  type MusicSort,
  randomMusicSeed,
} from '@/musicListQuery'

// The order an artist's albums open in: the latest released first.
export const ARTIST_ALBUM_SORT = MUSIC_SORTS.release

// The music sort each of Home's shelf orders is, so an album's card there shows the date its shelf is in order of.
export const SHELF_MUSIC_SORTS = {
  [SHELF_ORDERS.added]: MUSIC_SORTS.added,
  [SHELF_ORDERS.released]: MUSIC_SORTS.release,
} as const satisfies Record<ShelfOrder, MusicSort>

// The order a list of albums is in: its sort, the way it runs, and what a random one is dealt by.
export type AlbumOrdering = { sort: MusicSort; order: SortDirection; seed: number }

// A sort as it is first picked: the way it is most often wanted, and a new deal for Randomly.
export const albumOrderingOf = (sort: MusicSort): AlbumOrdering => ({
  sort,
  order: MUSIC_DEFAULT_ORDERS[sort],
  seed: sort === MUSIC_SORTS.random ? randomMusicSeed() : 0,
})

type AlbumKey = string | number | null

type AlbumKeyProps = { album: AlbumSummary; seed: number }

// When an album came out, as the server orders by it: its date, else its year, else nothing.
const releasedOf = ({ releaseDate, year }: AlbumSummary): string | null =>
  releaseDate ?? (year === null ? null : String(year))

// An album's place in a random order dealt by `seed`, the server's own hash of its id.
const shuffleRankOf = ({ album, seed }: AlbumKeyProps): number =>
  (album.id * (1103515245 + seed * 2)) % 2147483647

/**
 * What each sort orders an album by, as the server's own listing does (`ALBUM_FIELDS` in its
 * music SQL), so a list sorted here and one the server sorted read alike.
 */
const ALBUM_KEYS = {
  [MUSIC_SORTS.title]: ({ album }) => album.sortTitle.toLocaleLowerCase(),
  [MUSIC_SORTS.artist]: ({ album }) => album.artists[0]?.name.toLocaleLowerCase() ?? null,
  [MUSIC_SORTS.year]: ({ album }) => album.year,
  [MUSIC_SORTS.added]: ({ album }) => album.addedAt,
  [MUSIC_SORTS.release]: ({ album }) => releasedOf(album),
  [MUSIC_SORTS.played]: ({ album }) => album.playedAt ?? null,
  [MUSIC_SORTS.plays]: ({ album }) => album.plays ?? 0,
  [MUSIC_SORTS.random]: shuffleRankOf,
  [MUSIC_SORTS.modified]: ({ album }) => album.modifiedAt ?? null,
  [MUSIC_SORTS.size]: ({ album }) => album.size ?? null,
} as const satisfies Record<MusicSort, (props: AlbumKeyProps) => AlbumKey>

const SIGNS = {
  [SORT_DIRECTIONS.ascending]: 1,
  [SORT_DIRECTIONS.descending]: -1,
} as const satisfies Record<SortDirection, number>

type KeyPair = { a: AlbumKey; b: AlbumKey }

const byKey = ({ a, b }: KeyPair): number => {
  if (typeof a === 'number' && typeof b === 'number') return a - b
  return String(a).localeCompare(String(b))
}

type AlbumPair = { a: AlbumSummary; b: AlbumSummary }

// Albums as a discography reads: by year, the undated last, then by title.
const byYearThenTitle = ({ a, b }: AlbumPair): number =>
  (a.year ?? Number.MAX_SAFE_INTEGER) - (b.year ?? Number.MAX_SAFE_INTEGER) ||
  a.sortTitle.localeCompare(b.sortTitle)

// The way the sort runs is the one it is most often wanted when left out; the same seed deals the same random order.
type SortedAlbumsProps = Pick<AlbumOrdering, 'sort'> &
  Partial<AlbumOrdering> & { albums: readonly AlbumSummary[] }

/**
 * The albums in the order `sort` names, a new list each time. An album with nothing to order by
 * (no date, no size, never played) comes last whichever way the sort runs; albums that tie fall back to
 * the discography's order, then their ids.
 */
export const sortedAlbums = ({
  albums,
  sort,
  order = MUSIC_DEFAULT_ORDERS[sort],
  seed = 0,
}: SortedAlbumsProps): AlbumSummary[] => {
  const keyOf = ALBUM_KEYS[sort]
  const sign = SIGNS[order]
  const byOwnKey = ({ a, b }: AlbumPair): number => {
    const [keyA, keyB] = [keyOf({ album: a, seed }), keyOf({ album: b, seed })]
    if (keyA === null || keyB === null) return Number(keyA === null) - Number(keyB === null)
    return sign * byKey({ a: keyA, b: keyB })
  }
  return albums.toSorted((a, b) => byOwnKey({ a, b }) || byYearThenTitle({ a, b }) || a.id - b.id)
}
