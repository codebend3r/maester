import {
  type AlbumDetails,
  type AlbumSummary,
  MATCH_STATES,
  type MediaItem,
  type Track,
} from '@raven/core'

import type { ListState } from '@/library/listState'

// A music library's albums no MusicBrainz release was found for, as raven's Unmatched albums tab lists them.
export const unmatchedAlbumsOf = (albums: readonly AlbumSummary[]): AlbumSummary[] =>
  albums.filter(({ match }) => match === MATCH_STATES.unmatched)

// Entries of several libraries in the order each library sent them, one library after another.
export const inLibraryOrder = <T>(entries: readonly T[]): T[] => [...entries]

// A song a list names before its album is read: its track's id and the album whose page holds it.
export type ListedSong = { id: number; albumId: number }

// Music files as the songs they list; a file that is no album's track is none.
export const songsOfMedia = (media: readonly MediaItem[]): ListedSong[] =>
  media.flatMap(({ id, album }) => (album === null ? [] : [{ id, albumId: album.id }]))

// The albums a list of songs needs read to play them as tracks, each once, in the order first met.
export const albumIdsOf = (songs: readonly ListedSong[]): number[] => [
  ...new Set(songs.map(({ albumId }) => albumId)),
]

type TracksOfSongsProps = {
  songs: readonly ListedSong[]
  // The album pages read so far, in any order.
  pages: readonly AlbumDetails[]
}

/**
 * Songs as the tracks their albums' pages hold, in the songs' order, so a row shows and plays the
 * track the server keeps rather than one guessed from the file; a song whose album has not been
 * read, or that holds no such track, is left out.
 */
export const tracksOfSongs = ({ songs, pages }: TracksOfSongsProps): Track[] => {
  const held = new Map(pages.flatMap(({ tracks }) => tracks).map((track) => [track.id, track]))
  return songs.flatMap(({ id }): Track[] => {
    const track = held.get(id)
    return track === undefined ? [] : [track]
  })
}

// Where one album's page stands, as `useQueries` reports it.
type AlbumRead = {
  data: AlbumDetails | undefined
  error: Error | null
  isSuccess: boolean
  isPending: boolean
}

type ListedTracksOfProps = {
  // The songs listed, in the list's order.
  songs: readonly ListedSong[]
  // Where the listing of those songs stands.
  listing: ListState
  // Each album `albumIdsOf` named, as it is read.
  albums: readonly AlbumRead[]
}

/**
 * A list of songs as the tracks they are, as `tracksOfSongs` takes them from the albums read. The
 * list is read once the songs and every album are, and fails with the first failure of either.
 */
export const listedTracksOf = ({ songs, listing, albums }: ListedTracksOfProps) => ({
  tracks: tracksOfSongs({
    songs,
    pages: albums.flatMap(({ data }) => (data === undefined ? [] : [data])),
  }),
  listing: {
    ...listing,
    failure: listing.failure ?? albums.find(({ error }) => error !== null)?.error ?? null,
    isRead: listing.isRead && albums.every(({ isSuccess }) => isSuccess),
  },
})

/**
 * How many songs a list reads the albums of at a time: more than a screen holds, so the rows
 * just past the bottom are ready before they scroll in, and the rest wait until the list nears
 * its end.
 */
export const LISTED_PAGE = 30

type ListedPagesOfProps = { songs: readonly ListedSong[]; pages: number }

// The songs of a list's first `pages` pages, the ones whose albums it reads.
export const listedPagesOf = ({ songs, pages }: ListedPagesOfProps): ListedSong[] =>
  songs.slice(0, pages * LISTED_PAGE)

type HasNextListedPageProps = {
  songs: readonly ListedSong[]
  // The songs read so far, as `listedPagesOf` gives them.
  shown: readonly ListedSong[]
  albums: readonly Pick<AlbumRead, 'isPending'>[]
}

// Whether a list near its end reads another page: one is left, and every album asked has answered.
export const hasNextListedPage = ({ songs, shown, albums }: HasNextListedPageProps): boolean =>
  shown.length < songs.length && albums.every(({ isPending }) => !isPending)

type StartAtOfProps = { tracks: readonly Track[]; trackId: number }

// Where in the whole list a row's song starts playing; the top when the list no longer holds it.
export const startAtOf = ({ tracks, trackId }: StartAtOfProps): number =>
  Math.max(
    0,
    tracks.findIndex(({ id }) => id === trackId),
  )
