import { touchSideOf } from '@raven/core'
import { CoverVisualizer } from '@raven/native'
import { Pressable, StyleSheet, View } from 'react-native'

import { type Hold, holdPropsOf } from '@/layouts/holdProps'
import { Cover } from '@/layouts/MusicParts.touch'
import { coverLabelOf, equalizerBandOf, useCoverVisualizer } from '@/layouts/playingCoverKit'
import { SkipMark } from '@/layouts/PlayerMark.touch'
import { type SkipTarget, useSkipMark } from '@/layouts/useSkipLadder'
import { useTapLadder } from '@/layouts/useTapLadder'
import type { Picture } from '@/queries/cards'
import { SIZES } from '@/theme/appTheme'
import { themedStyles, useTheme } from '@/theme/useTheme'

type PlayingCoverProps = SkipTarget & {
  cover: Picture | null
  title: string
  size: number
  isPlaying: boolean
  // The long press that opens the playing track's menu.
  hold: Hold | undefined
}

// The cover's mark sits over the cover itself, which has no insets to keep clear of.
const NO_SIDES = {} as const

/**
 * Now Playing's cover under the thumb, as the TV draws it: the equalizer always over it,
 * following the sound, across the cover's lower half, or, for a track with no artwork, the whole
 * square the cover would fill. A lone press draws the next of the five equalizers, which the
 * player's preferences keep and Settings picks too. Its taps are the video player's
 * (`useTapLadder`): a double tap on its right half skips forward and on its left half back, 10
 * seconds and then 20 and 30 as the taps go on, the pair leaving the equalizer as it was, since
 * a lone press waits out the double tap's window, and how far it went shows in the middle of the
 * cover. A long press opens the playing track's menu.
 */
export const PlayingCover = ({
  cover,
  title,
  size,
  isPlaying,
  position,
  onSeek,
  hold,
}: PlayingCoverProps) => {
  const { visualizer, next } = useCoverVisualizer()
  const played = useTheme((theme) => theme.palette.played)
  const styles = useStyles()
  const hasCover = cover !== null
  const { skipped, skipBy } = useSkipMark({ transport: { position, onSeek } })
  const taps = useTapLadder({ onSkip: skipBy, onLone: next })
  return (
    <Pressable
      accessibilityLabel={coverLabelOf({ hasCover, visualizer })}
      accessibilityRole="button"
      {...holdPropsOf(hold)}
      onPress={({ nativeEvent }) =>
        taps.tap(touchSideOf({ x: nativeEvent.locationX, width: size }))
      }
      style={styles.plate}
    >
      <Cover cover={cover} size={size} title={title} />
      <View pointerEvents="none" style={styles.band}>
        <CoverVisualizer
          accent={played}
          height={equalizerBandOf({ size, hasCover })}
          isPlaying={isPlaying}
          visualizer={visualizer}
          width={size}
        />
      </View>
      {skipped !== null && (
        <SkipMark isAtSide={false} key={skipped.count} sides={NO_SIDES} step={skipped.step} />
      )}
    </Pressable>
  )
}

const useStyles = themedStyles(() =>
  StyleSheet.create({
    plate: { borderRadius: SIZES.radius, overflow: 'hidden' },
    band: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  }),
)
