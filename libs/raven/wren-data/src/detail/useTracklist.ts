import type { AlbumTrack, QueueSource, Track } from '@raven/core'
import { playingIdOf, useAudioQueue } from '@raven/ui/headless'
import { useState } from 'react'
import { useToast } from '@/stores/toast'

// What a row of either page's tracklist is drawn from; a playlist's row has the same fields.
export type TracklistRow = Pick<AlbumTrack, 'id' | 'index' | 'label' | 'length' | 'track'>

type UseTracklistRowsProps = {
  tracks: readonly Track[]
  // The album or the playlist the queue says it plays from.
  source: QueueSource
}

type UseTracklistProps = UseTracklistRowsProps & {
  // What the toast says once the tracks are queued.
  queued: string
}

/**
 * What every row of an album's or a playlist's tracklist shares, in every Wren: its name and
 * length, whether it is the one playing, and the press that plays the page from it.
 */
export const useTracklistRows = ({ tracks, source }: UseTracklistRowsProps) => {
  const playingId = useAudioQueue(playingIdOf)
  const playTracks = useAudioQueue((store) => store.playTracks)
  const playFrom = (index: number) => playTracks({ tracks, startAt: index, source })
  return {
    playingId,
    playFrom,
    rowPropsOf: ({ id, index, label, length, track }: TracklistRow) => ({
      isCurrent: id === playingId,
      label,
      length,
      onPress: () => playFrom(index),
      track,
    }),
  }
}

/**
 * What an album's and a playlist's page do with their tracks: play them from the top, shuffled
 * or from a row, queue them with a toast, and open their More sheet, which reads them through
 * `tracksOf`.
 */
export const useTracklist = ({ tracks, source, queued }: UseTracklistProps) => {
  const rows = useTracklistRows({ tracks, source })
  const playTracks = useAudioQueue((store) => store.playTracks)
  const addToQueue = useAudioQueue((store) => store.addToQueue)
  const toast = useToast((state) => state.show)
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  return {
    ...rows,
    tracksOf: async () => tracks,
    play: () => playTracks({ tracks, source }),
    shuffle: () => playTracks({ tracks, source, isShuffled: true }),
    queue: () => {
      addToQueue(tracks)
      toast(queued)
    },
    isMenuOpen,
    openMenu: () => setIsMenuOpen(true),
    closeMenu: () => setIsMenuOpen(false),
  }
}
