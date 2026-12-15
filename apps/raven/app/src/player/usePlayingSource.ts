import type { MediaTracks } from '@raven/core'
import { useMemo } from 'react'

import { DEVICE_TRAITS } from '@/platform/devicePlatform'
import { sidecarTracksOf } from '@/player/captions'
import { PLAYER_BUFFER } from '@/player/playerBuffer'
import type { Sourced } from '@/player/usePlaybackSession'

const IS_SEEKING_TO_RESUME = DEVICE_TRAITS.shouldSeekToResume

type UsePlayingSourceProps = {
  // What the session handed out for the attempt; null until it has.
  sourced: Sourced | null
  tracks: MediaTracks | null
  // Where the attempt starts, in seconds.
  startAt: number
}

type PlayingSourceProps = UsePlayingSourceProps & { sourced: Sourced }

// The player's source for one attempt: sidecars only for a file played as it is, the start only where the player seeks to it itself.
const playingSourceOf = ({ sourced, tracks, startAt }: PlayingSourceProps) => {
  const textTracks =
    sourced.sidecars.length > 0
      ? { textTracks: sidecarTracksOf({ sidecars: sourced.sidecars, tracks }) }
      : {}
  const start = IS_SEEKING_TO_RESUME ? {} : { startPosition: startAt * 1000 }
  return {
    uri: sourced.source.uri,
    headers: sourced.source.headers,
    bufferConfig: PLAYER_BUFFER,
    ...textTracks,
    ...start,
  }
}

// The session hands out a new source for each attempt, which the player loads from its spot.
export const usePlayingSource = ({ sourced, tracks, startAt }: UsePlayingSourceProps) =>
  useMemo(
    () => (sourced === null ? null : playingSourceOf({ sourced, tracks, startAt })),
    [sourced, tracks, startAt],
  )
