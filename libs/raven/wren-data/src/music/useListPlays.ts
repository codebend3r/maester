import type { Track } from '@raven/core'
import { useAudioQueue } from '@raven/ui/headless'
import { startAtOf } from '@raven/wren'

import { toastFailure } from '@/stores/toast'

// Every song of a list, read as a play needs them.
export type TracksOf = () => Promise<readonly Track[]>

/**
 * The plays of a list read a page at a time: `play` fills the queue with the whole list, in its
 * order or shuffled, and `playFrom` plays it from a row's song. Each reads the whole list first;
 * a read the server refuses is said in the toast.
 */
export const useListPlays = (tracksOf: TracksOf) => {
  const playTracks = useAudioQueue((store) => store.playTracks)
  const play = (isShuffled: boolean) => () => {
    tracksOf().then((tracks) => playTracks({ tracks, isShuffled }), toastFailure)
  }
  const playFrom = (trackId: number) => () => {
    tracksOf().then(
      (tracks) => playTracks({ tracks, startAt: startAtOf({ tracks, trackId }) }),
      toastFailure,
    )
  }
  return { play, playFrom }
}
