import { BUTTON_TONES, Button, EQUALIZER_SIZES, classNames } from '@raven/ui'
import type { Track } from '@raven/core'
import { AUDIO_STATES, playingTrackOf, useAudioQueue } from '@raven/ui/headless'
import type { ComponentType, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { TRACK_LIST_COPY } from '@/components/TrackList/copy'
import { AlbumCover } from '@/components/AlbumCover/AlbumCover'
import { RepeatMark } from '@/components/RepeatMark/RepeatMark'
import { Equalizer } from '@/components/Equalizer/Equalizer'
import { Bone } from '@/components/Skeleton/Skeleton'
import { POSTER_SIZES } from '@/lib/posters'
import { trackLength } from '@/lib/music'
import { useMusicLinks } from '@/lib/useMusicLinks'
import styles from '@/components/TrackList/TrackList.module.scss'
import { COMMON_COPY } from '@/lib/copy'
import { useDrawnFirst } from '@/lib/useDrawnFirst'

// What a row's leading cell shows: the equalizer while its track is the queue's, else its number.
const LEAD_KINDS = { equalizer: 'equalizer', number: 'number' } as const
type LeadKind = (typeof LEAD_KINDS)[keyof typeof LEAD_KINDS]

type LeadProps = { number: number | null; isPlaying: boolean }

type RowEqualizerProps = LeadProps

const RowEqualizer = ({ isPlaying }: RowEqualizerProps) => (
  <Equalizer isPlaying={isPlaying} size={EQUALIZER_SIZES.small} />
)

type TrackNumberProps = LeadProps

const TrackNumber = ({ number }: TrackNumberProps) => number ?? ''

const LEADS = {
  [LEAD_KINDS.equalizer]: RowEqualizer,
  [LEAD_KINDS.number]: TrackNumber,
} as const satisfies Record<LeadKind, ComponentType<LeadProps>>

type TrackRowProps = {
  track: Track
  // What the row's leading cell shows: the track's number on its disc, or its place in a queue.
  number: number | null
  isPlaying: boolean
  isPaused: boolean
  onPlay: () => void
  // The row's own controls at its end, after the length.
  trail: ReactNode
  // Whether the row names the artists, which an album by one artist need not.
  shouldShowArtists: boolean
  shouldShowAlbumCover: boolean
  hasWideTrail: boolean
}

const TrackRow = ({
  track,
  number,
  isPlaying,
  isPaused,
  onPlay,
  trail,
  shouldShowArtists,
  shouldShowAlbumCover,
  hasWideTrail,
}: TrackRowProps) => {
  const links = useMusicLinks()
  const isCurrent = isPlaying || isPaused
  const Lead = LEADS[isCurrent ? LEAD_KINDS.equalizer : LEAD_KINDS.number]
  return (
    <li
      className={classNames([
        styles.row,
        isCurrent && styles.current,
        shouldShowAlbumCover && styles.withCover,
        hasWideTrail && styles.wideTrail,
      ])}
      aria-current={isCurrent ? 'true' : undefined}
    >
      {shouldShowAlbumCover && (
        <span className={styles.cover}>
          <AlbumCover
            album={{
              id: track.albumId,
              title: track.album.title,
              coverVersion: track.album.coverVersion,
            }}
            sizes={POSTER_SIZES.download}
          />
        </span>
      )}
      <span className={styles.number} aria-hidden="true">
        <Lead number={number} isPlaying={isPlaying} />
      </span>
      <Button
        tone={BUTTON_TONES.ghost}
        className={styles.play}
        icon={isPlaying ? 'pause' : 'play'}
        aria-label={
          isPlaying ? TRACK_LIST_COPY.pause(track.title) : TRACK_LIST_COPY.play(track.title)
        }
        onClick={onPlay}
      />
      <span className={styles.title}>
        <span className={styles.heading}>
          <span className={styles.name}>{track.title}</span>
          <RepeatMark trackId={track.id} />
        </span>
        {shouldShowArtists && (
          <span className={styles.artists}>
            {track.artists.map((artist, index) => (
              <span key={artist.id}>
                {index > 0 && COMMON_COPY.listSeparator}
                <Link to={links.artist(artist.id)}>{artist.name}</Link>
              </span>
            ))}
          </span>
        )}
      </span>
      <span className={styles.length}>{trackLength(track.duration)}</span>
      {trail && <span className={styles.trail}>{trail}</span>}
    </li>
  )
}

// What a row's controls are told: the track and its place in the list.
export type TrailProps = { track: Track; index: number }

type TrackListProps = {
  tracks: readonly Track[]
  // Plays the track at `index` among `tracks`: an album starts its queue there, a queue jumps.
  onPlay: (index: number) => void
  // The number each row shows; the track's own number when left out.
  numberOf?: (props: TrailProps) => number | null
  /**
   * Which row is the playing one, by place: the queue, where a track can
   * be listed twice. Left out, the row whose track is playing is.
   */
  currentPlace?: number | null
  // Controls at the end of each row, given the track and its place.
  Trail?: (props: TrailProps) => ReactNode
  // Whether every row names its artists; on by default, off for an album by one artist.
  shouldShowArtists?: boolean
  shouldShowAlbumCovers?: boolean
  /**
   * Whether each row ends in two controls or more, in a list without covers: a phone's row
   * then closes its gaps and sets the length under the title, so the title keeps its room.
   */
  hasWideTrail?: boolean
  label: string
}

// A track's own number, the list's default.
const ownNumber: NonNullable<TrackListProps['numberOf']> = ({ track }) => track.number

/**
 * Tracks as a list: a number, or the equalizer for the queue's track, a play
 * button, the title (and artists) with a mark when the song repeats, the
 * length, and any controls of the row's own. The row that plays is marked, and its button pauses.
 */
export const TrackList = ({
  tracks,
  onPlay,
  numberOf = ownNumber,
  Trail,
  currentPlace,
  shouldShowArtists = true,
  shouldShowAlbumCovers = false,
  hasWideTrail = false,
  label,
}: TrackListProps) => {
  const playing = useAudioQueue(playingTrackOf)
  const state = useAudioQueue((store) => store.state)
  const toggle = useAudioQueue((store) => store.toggle)
  const drawn = useDrawnFirst({ items: tracks })
  return (
    <ol className={styles.list} aria-label={label}>
      {drawn.map((track, index) => {
        const isCurrent =
          currentPlace === undefined ? (playing?.id ?? null) === track.id : index === currentPlace
        const isPlaying =
          isCurrent && (state === AUDIO_STATES.playing || state === AUDIO_STATES.loading)
        return (
          <TrackRow
            // oxlint-disable-next-line react/no-array-index-key -- a list can hold a track twice
            key={`${track.id}-${index}`}
            track={track}
            number={numberOf({ track, index })}
            isPlaying={isPlaying}
            isPaused={isCurrent && state === AUDIO_STATES.paused}
            onPlay={() => (isCurrent ? toggle() : onPlay(index))}
            trail={Trail !== undefined && <Trail track={track} index={index} />}
            shouldShowArtists={shouldShowArtists}
            shouldShowAlbumCover={shouldShowAlbumCovers}
            hasWideTrail={hasWideTrail}
          />
        )
      })}
    </ol>
  )
}

// How many rows stand in while the tracks are read.
const SKELETON_COUNT = 12

// The tracks on their way, as rows of the list's own shape: a title over its artists.
export const TrackListSkeleton = () => (
  <ol className={styles.list} aria-hidden="true">
    {Array.from({ length: SKELETON_COUNT }, (_, index) => (
      <li key={index} className={styles.row}>
        <span className={styles.title}>
          <Bone shape="text" width="half" />
          <Bone shape="small" width="short" />
        </span>
      </li>
    ))}
  </ol>
)
