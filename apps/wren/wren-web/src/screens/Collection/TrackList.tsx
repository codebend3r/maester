import { type Track, artistNames, formatDuration } from '@raven/core'
import { playingIdOf, useAudioQueue } from '@raven/ui/headless'
import { SONG_LEADS } from '@raven/wren'
import { PlayButtons } from '@/components/PlayButtons/PlayButtons'
import { TrackRow } from '@/components/TrackRow/TrackRow'
import { useCovers } from '@/music/useCovers'
import { type TracksOf, useListPlays } from '@/music/useListPlays'
import styles from '@/screens/Collection/TrackList.module.scss'

type TrackActionsProps = { tracksOf: TracksOf }

// Play and Shuffle over a list of songs, sharing the width they are given.
export function TrackActions({ tracksOf }: TrackActionsProps) {
  const { play } = useListPlays(tracksOf)
  return (
    <div className={styles.actions}>
      <PlayButtons onPlay={play(false)} onShuffle={play(true)} />
    </div>
  )
}

type TrackListProps = {
  // The songs read so far, the rows drawn.
  tracks: readonly Track[]
  tracksOf: TracksOf
}

// A row for each song, with its cover and its artists, which plays the whole list from there.
export function TrackList({ tracks, tracksOf }: TrackListProps) {
  const { trackCoverOf } = useCovers()
  const { playFrom } = useListPlays(tracksOf)
  const playingId = useAudioQueue(playingIdOf)
  return (
    <ul className={styles.list}>
      {tracks.map((track, index) => (
        // oxlint-disable-next-line react/no-array-index-key -- a page read while the library changes can repeat a song, as the apps' list keys allow
        <li className={styles.row} key={`${track.id}:${index}`}>
          <TrackRow
            isCurrent={track.id === playingId}
            label={track.title}
            lead={{ kind: SONG_LEADS.art, cover: trackCoverOf(track) }}
            length={formatDuration(track.duration)}
            onPress={playFrom(track.id)}
            subtitle={artistNames(track)}
            track={track}
          />
        </li>
      ))}
    </ul>
  )
}
