import { type Track, artistNames, formatBytes, playlistFactsOf } from '@raven/core'
import { BROWSE_KINDS, type BrowseTarget, browseIdOf, downloadKeyOf } from '@raven/native/headless'

import { COUNTS_COPY, countsLineOf, factsLineOf, LIBRARY_PAGE_COPY } from '@raven/wren'
import { type DownloadsValues, isUnderway, usedBytesOf } from '@/downloads/downloadEntries'
import { downloadedLibraryOf } from '@/downloads/downloadViews'

// What a row stands for: an album or a playlist, never a lone song.
export type DownloadedTarget = Exclude<BrowseTarget, { kind: typeof BROWSE_KINDS.track }>

// One downloaded album or playlist as its row shows it, and what it plays.
export type DownloadedRow = {
  key: string
  title: string
  line: string
  // The bytes its tracks take on the device.
  bytes: number
  target: DownloadedTarget
  tracks: readonly Track[]
  // The cover saved with it, or null.
  artworkUri: string | null
}

type DownloadRowsOfProps = Pick<DownloadsValues, 'entries' | 'playlists'> & {
  serverId: string
  // The `file://` address a download's path is at now.
  uriOf: (path: string) => string
}

type AlbumLineOfProps = { artists: string; done: number; total: number }

// "Sia · 1 track", or "Sia · 1 of 20 tracks" for an album downloaded in part.
const albumLineOf = ({ artists, done, total }: AlbumLineOfProps): string =>
  factsLineOf([
    artists,
    done < total ? COUNTS_COPY.partOf({ done, total }) : countsLineOf({ tracks: done }),
  ])

type RowOfProps = {
  target: DownloadedTarget
  title: string
  lineOf: (tracks: readonly Track[]) => string
}

/**
 * Library's Downloads, read from the device alone: the albums, then the playlists, downloaded
 * from `serverId`, each with its finished tracks, what they take and the cover saved with them.
 */
export const downloadRowsOf = ({
  entries,
  playlists,
  serverId,
  uriOf,
}: DownloadRowsOfProps): DownloadedRow[] => {
  const library = downloadedLibraryOf({ entries, playlists, serverId, uriOf })
  const bytesOf = (tracks: readonly Track[]): number =>
    tracks.reduce(
      (sum, track) => sum + (entries[downloadKeyOf({ serverId, id: track.id })]?.bytes ?? 0),
      0,
    )
  const rowOf = ({ target, title, lineOf }: RowOfProps): DownloadedRow => {
    const tracks = library.tracksOf(target)
    return {
      key: browseIdOf(target),
      title,
      line: lineOf(tracks),
      bytes: bytesOf(tracks),
      target,
      tracks,
      artworkUri: library.artworkOf(target),
    }
  }
  return [
    ...library.albums().map((album) =>
      rowOf({
        target: { kind: BROWSE_KINDS.album, albumId: album.id },
        title: album.title,
        lineOf: (tracks) =>
          albumLineOf({
            artists: artistNames(album),
            done: tracks.length,
            total: Math.max(album.trackCount, tracks.length),
          }),
      }),
    ),
    ...library.playlists().map((playlist) =>
      rowOf({
        target: { kind: BROWSE_KINDS.playlist, playlistId: playlist.id },
        title: playlist.name,
        lineOf: () => playlistFactsOf({ playlist }),
      }),
    ),
  ]
}

// Every downloaded track once, in the rows' order, for Play and Shuffle.
export const allTracksOf = (rows: readonly DownloadedRow[]): Track[] => [
  ...new Map(
    rows.flatMap(({ tracks }) => tracks.map((track) => [track.id, track] as const)),
  ).values(),
]

type DownloadsSummary = {
  // The albums with a finished track, as the Downloads screen lists them.
  albums: number
  // Every row the Downloads screen lists: its albums and its playlists.
  count: number
  // Whether an album or a playlist still has tracks on their way.
  isDownloading: boolean
  // Whether nothing is downloaded or on its way.
  isEmpty: boolean
  // All of it in words: "6 albums · 2.9 GB · 1 downloading", or "None yet".
  line: string
}

type DownloadsSummaryOfProps = Pick<DownloadsValues, 'entries' | 'playlists'> & { serverId: string }

/**
 * How many albums and playlists have a track queued or coming in: a track two of them share is on
 * its way for both, as each one's Download button says.
 */
const downloadingOf = ({ entries, playlists, serverId }: DownloadsSummaryOfProps): number => {
  const underway = Object.values(entries).filter(
    (entry) => entry.serverId === serverId && isUnderway(entry),
  )
  const tracks = new Set(underway.map(({ mediaId }) => mediaId))
  const albums = new Set(underway.flatMap(({ album }) => (album === null ? [] : [album.id])))
  const lists = Object.values(playlists).filter(
    (each) => each.serverId === serverId && each.mediaIds.some((id) => tracks.has(id)),
  )
  return albums.size + lists.length
}

/**
 * What is downloaded from `serverId`, as the tablet's sidebar, its rail and Library's card all
 * say it: counted as the Downloads screen lists it, and in words.
 */
export const downloadsSummaryOf = ({
  entries,
  playlists,
  serverId,
}: DownloadsSummaryOfProps): DownloadsSummary => {
  const library = downloadedLibraryOf({ entries, playlists, serverId, uriOf: (path) => path })
  const albums = library.albums().length
  const lists = library.playlists().length
  const downloading = downloadingOf({ entries, playlists, serverId })
  const bytes = usedBytesOf(
    Object.fromEntries(Object.entries(entries).filter(([, entry]) => entry.serverId === serverId)),
  )
  const line = factsLineOf([
    countsLineOf({ albums, playlists: lists }),
    bytes > 0 ? formatBytes(bytes) : null,
    downloading > 0 ? LIBRARY_PAGE_COPY.downloading(downloading) : null,
  ])
  return {
    albums,
    count: albums + lists,
    isDownloading: downloading > 0,
    isEmpty: line === '',
    line: line === '' ? LIBRARY_PAGE_COPY.noneYet : line,
  }
}
