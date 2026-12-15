import type { Track } from '@raven/core'
import {
  type NowPlayingTrack as SharedNowPlayingTrack,
  useNowPlaying as useSharedNowPlaying,
} from '@raven/wren-data'
import { type Cover, useCovers } from '@/music/useCovers'

// The playing track as every player draws it: the mini player, the player bar, Now Playing.
export type NowPlayingTrack = SharedNowPlayingTrack<Cover>

type UseNowPlayingProps = { track: Track }

// The playing track's cover, artists, length and error, which every player shows.
export const useNowPlaying = ({ track }: UseNowPlayingProps): NowPlayingTrack =>
  useSharedNowPlaying({ track, trackCoverOf: useCovers().trackCoverOf })
