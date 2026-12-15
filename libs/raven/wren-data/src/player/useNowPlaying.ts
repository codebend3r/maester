import { type Track, artistNames } from '@raven/core'
import { useAudioQueue } from '@raven/ui/headless'

// The playing track as every player draws it: the mini player, the bars, the TV's sidebar, Now Playing.
export type NowPlayingTrack<Picture> = {
  track: Track
  cover: Picture | null
  // "Radiohead", or every artist it credits.
  artists: string
  // How long it is, in seconds: the engine's once it knows, the library's until then.
  length: number
  // What went wrong playing, or null.
  error: string | null
}

type UseNowPlayingProps<Picture> = {
  track: Track
  // The track's cover, as the app draws it.
  trackCoverOf: (track: Track) => Picture | null
}

// The playing track's cover, artists, length and error, which every player shows.
export const useNowPlaying = <Picture>({
  track,
  trackCoverOf,
}: UseNowPlayingProps<Picture>): NowPlayingTrack<Picture> => {
  const duration = useAudioQueue((store) => store.duration)
  const error = useAudioQueue((store) => store.error)
  return {
    track,
    cover: trackCoverOf(track),
    artists: artistNames(track),
    length: duration ?? track.duration ?? 0,
    error,
  }
}
