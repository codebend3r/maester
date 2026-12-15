import type { Track } from '@raven/core'
import {
  type NowPlayingTrack as SharedNowPlayingTrack,
  useNowPlaying as useSharedNowPlaying,
} from '@raven/wren-data'

import { type Cover, useCovers } from '@/music/useCovers'
import type { WrenSession } from '@/useWren'

// The playing track as every player on React Native draws it, its cover with the server's headers.
export type NowPlayingTrack = SharedNowPlayingTrack<Cover>

type UseNowPlayingProps = { session: Pick<WrenSession, 'server' | 'api'>; track: Track }

// The playing track's cover, artists, length and error, which every player shows.
export const useNowPlaying = ({ session, track }: UseNowPlayingProps): NowPlayingTrack => {
  const { trackCoverOf } = useCovers(session)
  return useSharedNowPlaying({ track, trackCoverOf })
}
