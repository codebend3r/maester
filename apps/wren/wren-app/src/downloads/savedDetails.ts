import type { AlbumDetails, PlaylistDetails } from '@raven/core'
import { deviceDisk } from '@raven/native'
import { BROWSE_KINDS, type BrowseTarget, type DownloadedLibrary } from '@raven/native/headless'
import type { Cover, SavedOf } from '@raven/wren-native'

import { useDownloads } from '@/downloads/downloadStore'
import { downloadedLibraryOf } from '@/downloads/downloadViews'

type LibraryFrom = (serverId: string) => DownloadedLibrary

// What is downloaded from a server, as the store holds it now.
const useDownloadedLibrary = (): LibraryFrom => {
  const entries = useDownloads((state) => state.entries)
  const playlists = useDownloads((state) => state.playlists)
  return (serverId) =>
    downloadedLibraryOf({ entries, playlists, serverId, uriOf: deviceDisk.uriOf })
}

/**
 * An album's page out of its downloads, for when the server does not answer: its songs on this
 * device, without the facts only the server knows. Null for an album not downloaded.
 */
export const useSavedAlbum = (): SavedOf<AlbumDetails> => {
  const libraryFrom = useDownloadedLibrary()
  return ({ serverId, id }) => {
    const library = libraryFrom(serverId)
    const album = library.albums().find((each) => each.id === id)
    if (album === undefined) return null
    const tracks = library.tracksOf({ kind: BROWSE_KINDS.album, albumId: id })
    return {
      album,
      tracks,
      label: null,
      genres: [],
      mbid: null,
      discCount: new Set(tracks.map(({ disc }) => disc)).size,
      isFavourite: false,
    }
  }
}

// A playlist's page out of its downloads, as `useSavedAlbum` is an album's.
export const useSavedPlaylist = (): SavedOf<PlaylistDetails> => {
  const libraryFrom = useDownloadedLibrary()
  return ({ serverId, id }) => {
    const library = libraryFrom(serverId)
    const playlist = library.playlists().find((each) => each.id === id)
    if (playlist === undefined) return null
    return { playlist, tracks: library.tracksOf({ kind: BROWSE_KINDS.playlist, playlistId: id }) }
  }
}

type UseSavedCoverProps = { serverId: string; target: BrowseTarget }

// The cover saved with an album's or a playlist's downloads, or null.
export const useSavedCover = ({ serverId, target }: UseSavedCoverProps): Cover | null => {
  const uri = useDownloadedLibrary()(serverId).artworkOf(target)
  return uri === null ? null : { uri, headers: {} }
}
