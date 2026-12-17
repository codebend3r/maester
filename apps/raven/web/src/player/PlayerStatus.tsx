import type { MediaItem, PlaybackMode, StreamQuality } from '@raven/core'
import type { ReactNode } from 'react'
import { PLAYBACK_MODE_NAMES, useClock } from '@raven/ui/headless'
import { STAGE_COPY } from '@/player/copy'
import { playingCodec, playingRange, playingResolution } from '@/player/playbackFacts'
import styles from '@/player/PlayerStatus.module.scss'
import { CodecChip, PictureChip, RangeChip, ResolutionChip } from '@raven/ui'

type PlayerStatusProps = {
  media: MediaItem | null
  mode: PlaybackMode
  quality: StreamQuality | null
  // The playing audio's channels ("5.1", "7.1"); null until they are known.
  channels: string | null
  // What plays next, under the chips, when the title came with more after it.
  children?: ReactNode
}

/**
 * The far end of the top bar, one thing under another: the time of day, how
 * the video is playing as chips (the size, codec and range that reach the
 * screen, the audio's channels, and the way they get there), then what plays
 * next.
 */
export const PlayerStatus = ({ media, mode, quality, channels, children }: PlayerStatusProps) => {
  const clock = useClock()
  const resolution = playingResolution({ media, mode, quality })
  const codec = playingCodec({ media, mode })
  const range = playingRange({ media, mode })
  return (
    <div className={styles.status}>
      <span className={styles.clock}>{clock}</span>
      <ul className={styles.chips} aria-label={STAGE_COPY.playingAs}>
        {resolution != null && (
          <li>
            <ResolutionChip resolution={resolution} />
          </li>
        )}
        {codec != null && (
          <li>
            <CodecChip codec={codec} />
          </li>
        )}
        {range != null && (
          <li>
            <RangeChip range={range} />
          </li>
        )}
        {channels !== null && (
          <li>
            <PictureChip>{channels}</PictureChip>
          </li>
        )}
        <li>
          <PictureChip>{PLAYBACK_MODE_NAMES[mode]}</PictureChip>
        </li>
      </ul>
      {children}
    </div>
  )
}
