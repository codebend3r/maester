/**
 * Wren's data layer, the same on the phone, the TV and the web: the hooks over Raven's music
 * every Wren reads through a `WrenClient`, the stores it keeps on the device (the toast, the
 * recent searches, each song's progress and the prefs), and the hooks behind Settings' server
 * name and a detail page. No React Native, Expo or DOM: each app hands over its storage, its
 * pictures' form and its own router.
 */
export type { WrenClient } from '@/client'
export { type StorageProps } from '@/stores/persisted'
export { toastFailure, useToast } from '@/stores/toast'
export { configureRecentSearches, useRecentSearches } from '@/stores/recentSearches'
export { configureSongProgress, useSongProgress } from '@/stores/songProgress'
export { createWrenPrefsStore } from '@/prefs/wrenPrefs'
export { deviceSpotFor, useKeepSongProgress } from '@/music/songProgress'
export { useMusicLibraries } from '@/music/musicLibraries'
export {
  useAllAlbums,
  useAllArtists,
  useAllSongs,
  useFavouriteAlbums,
  useFavouriteArtists,
  useFavouriteTracks,
  useFinishedTracks,
  useInProgressTracks,
  useLibraryValues,
  usePlaylists,
  useRecentAlbums,
  useSongCount,
  useUnmatchedAlbums,
} from '@/music/listings'
export { type Pictures, picturesFor } from '@/music/pictures'
export { type PickerState, PICKER_STATES } from '@/music/pickerStates'
export { usePictureFallback } from '@/music/usePictureFallback'
export { type AlbumCoverPicker, useAlbumCoverPicker } from '@/music/useAlbumCoverPicker'
export { useAlbumTracks } from '@/music/useAlbumTracks'
export { useAlbumsPage } from '@/music/useAlbumsPage'
export { useGenresPage } from '@/music/useGenresPage'
export { useRailScrub } from '@/music/useRailScrub'
export { type TracksOf, useListPlays } from '@/music/useListPlays'
export { useTrackLike } from '@/music/useTrackLike'
export { type PickedPlaylist, useAddToPlaylist } from '@/music/useAddToPlaylist'
export { type NowPlayingTrack, useNowPlaying } from '@/player/useNowPlaying'
export { type SearchResults, useSearchResults } from '@/search/useSearchResults'
export { type ResultActions, useResultActions } from '@/search/useResultActions'
export { type CollectionSearch, useCollectionSearch } from '@/search/useCollectionSearch'
export { useServerNameField } from '@/settings/useServerNameField'
export {
  DETAIL_PAGE_KINDS,
  type DetailCopy,
  type DetailPage,
  useDetailPage,
} from '@/detail/useDetailPage'
export { type TracklistRow, useTracklist, useTracklistRows } from '@/detail/useTracklist'
