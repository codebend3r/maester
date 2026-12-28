import { formatDuration } from '@raven/core'
import { View } from 'react-native'

import { SCRUBBER_REACH, useTouchChromeStyles } from '@/layouts/PlayerChromeStyles.touch'
import type { Transport } from '@/layouts/playerKit'
import { Text, TEXT_VARIANTS } from '@/layouts/Text'
import { useScrub } from '@/layouts/useScrub'

type ScrubberProps = Pick<Transport, 'position' | 'onSeek'> & { duration: number }

/**
 * Where the video is, as a line to drag along: the finger's spot shows as it moves and is sought
 * on letting go. VoiceOver reads it as the time of the length, and skips by a swipe.
 */
const Scrubber = ({ position, duration, onSeek }: ScrubberProps) => {
  const styles = useTouchChromeStyles()
  const { share, lineProps } = useScrub({ position, duration, onSeek, inset: 0, canDrag: true })
  return (
    <View {...lineProps} hitSlop={SCRUBBER_REACH} style={styles.scrubber}>
      <View pointerEvents="none" style={styles.line}>
        <View style={[styles.played, { width: share }]} />
      </View>
      <View pointerEvents="none" style={[styles.thumb, { left: share }]} />
    </View>
  )
}

type TimelineProps = Pick<Transport, 'position' | 'duration' | 'onSeek'> & {
  // Held upright, the times are set larger.
  isUpright: boolean
}

/**
 * The time and the length over the two ends of the line to drag along, which runs the whole width
 * of the screen whatever shape the video is.
 */
export const Timeline = ({ position, duration, onSeek, isUpright }: TimelineProps) => {
  const styles = useTouchChromeStyles()
  const time = [styles.time, isUpright && styles.uprightTime]
  return (
    <View pointerEvents="box-none">
      <View pointerEvents="none" style={styles.times}>
        <Text style={time} variant={TEXT_VARIANTS.display}>
          {formatDuration(position)}
        </Text>
        <Text style={time} variant={TEXT_VARIANTS.display}>
          {formatDuration(duration)}
        </Text>
      </View>
      <Scrubber duration={duration ?? 0} onSeek={onSeek} position={position} />
    </View>
  )
}
