import {
  type Hold,
  type SkipStep,
  type TouchSide,
  formatDuration,
  playedFractionOf,
  playedShareOf,
  skipLabelOf,
  withinLength,
} from '@raven/core'
import { Icon } from '@raven/native'
import type { IconName } from '@raven/ui/iconDrawings'
import { useState } from 'react'
import { Animated, StyleSheet, View, type ViewStyle } from 'react-native'

import { PLAYER_COPY } from '@/layouts/playerKit'
import { SIDE_LOOKS } from '@/layouts/sideLooks'
import { Text, TEXT_VARIANTS } from '@/layouts/Text'
import { LINE_RATIO } from '@/layouts/textHeights'
import { MARK_TIMINGS, useMarkFade } from '@/layouts/useMarkFade'
import { TV_GUTTER, TV_SIZES, tvSize } from '@/theme/tvSizes'
import { pictureStyles, useTheme } from '@/theme/useTheme'

// What a press and a hold of left or right show on a TV: how far a skip went, and where a hold is.

const MARK_ICON = TV_SIZES.textLg

// Wide enough for the longest time, "10:00:00", so the readout never changes width as it runs.
const READOUT_WIDTH = tvSize(280)

// How large a held key's time stands: the largest thing on the player, since it is what is being chosen.
const HELD_TIME = TV_SIZES.textXl

// How tall the readout stands over the line, which the subtitles rise by while it shows.
export const READOUT_HEIGHT =
  (HELD_TIME + TV_SIZES.text) * LINE_RATIO + TV_SIZES.space1 * 2 + TV_SIZES.space2

// How strongly the stretch a hold has covered shows beside the played line, 0 to 1.
const STRETCH_OPACITY = 0.5

type GlassChipProps = { icon: IconName; text: string }

// An icon and its figure on the player's glass, as every mark over the picture wears them.
const GlassChip = ({ icon, text }: GlassChipProps) => {
  const styles = useStyles()
  const colour = useTheme((theme) => theme.overPicture.text)
  return (
    <View style={styles.chip}>
      <Icon colour={colour} name={icon} size={MARK_ICON} />
      <Text style={styles.chipText}>{text}</Text>
    </View>
  )
}

type HoldProps = { hold: Hold }

/**
 * The speed a hold runs at, 2× to 6×, beside its way's icon. It alone is said aloud, as it
 * changes, since the time never stands still.
 */
export const HoldSpeed = ({ hold: { direction, rate } }: HoldProps) => {
  const look = SIDE_LOOKS[direction]
  return (
    <View accessibilityLabel={look.run(rate)} accessibilityLiveRegion="polite" accessible>
      <GlassChip icon={look.icon} text={PLAYER_COPY.rate(rate)} />
    </View>
  )
}

// The time the video goes to as the key comes up.
export const HoldTime = ({ hold }: HoldProps) => {
  const styles = useStyles()
  return (
    <Text numberOfLines={1} style={styles.time} variant={TEXT_VARIANTS.display}>
      {formatDuration(hold.at)}
    </Text>
  )
}

type ReadoutLeftOfProps = { at: number; duration: number; width: number }

// Where the readout stands along a line `width` wide: over the thumb, and never past either end.
const readoutLeftOf = ({ at, duration, width }: ReadoutLeftOfProps): number =>
  withinLength({
    value: playedFractionOf({ at, duration }) * width - READOUT_WIDTH / 2,
    length: Math.max(0, width - READOUT_WIDTH),
  })

type HoldOnLineProps = HoldProps & { duration: number }

/**
 * What a held left or right is doing, riding the line over the thumb for as long as the key is
 * down: its speed over its time.
 */
export const HoldReadout = ({ hold, duration }: HoldOnLineProps) => {
  const styles = useStyles()
  const [width, setWidth] = useState(0)
  return (
    <View
      onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
      pointerEvents="none"
      style={styles.rail}
    >
      <View style={[styles.readout, { left: readoutLeftOf({ at: hold.at, duration, width }) }]}>
        <HoldSpeed hold={hold} />
        <HoldTime hold={hold} />
      </View>
    </View>
  )
}

// The stretch of the line a hold has covered so far, paler than what has been played.
export const HoldStretch = ({ hold: { from, at }, duration }: HoldOnLineProps) => {
  const styles = useStyles()
  return (
    <View
      style={[
        styles.stretch,
        {
          left: playedShareOf({ at: Math.min(from, at), duration }),
          width: playedShareOf({ at: Math.abs(at - from), duration }),
        },
      ]}
    />
  )
}

type SkipMarkProps = { step: SkipStep }

/**
 * How far a press of left or right went, "+10" beside its way's icon, standing a moment and
 * fading in the middle of the half of the picture its way points to, as under the thumb. Key it
 * by the skip, so each starts afresh.
 */
export const SkipMark = ({ step }: SkipMarkProps) => {
  const styles = useStyles()
  const { opacity, isGone } = useMarkFade({ isFading: true, timing: MARK_TIMINGS.mark })
  const look = SIDE_LOOKS[step.direction]
  const sides = {
    [-1]: styles.leftHalf,
    [1]: styles.rightHalf,
  } as const satisfies Record<TouchSide, ViewStyle>
  return (
    !isGone && (
      <View pointerEvents="none" style={[styles.half, sides[step.direction]]}>
        <Animated.View
          accessibilityLabel={look.skipped(step.seconds)}
          accessibilityLiveRegion="polite"
          accessible
          style={{ opacity }}
        >
          <GlassChip icon={look.icon} text={skipLabelOf(step)} />
        </Animated.View>
      </View>
    )
  )
}

const useStyles = pictureStyles((colours) =>
  StyleSheet.create({
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: TV_SIZES.space2,
      paddingVertical: TV_SIZES.space1,
      paddingHorizontal: TV_SIZES.space4,
      borderRadius: TV_SIZES.radiusPill,
      backgroundColor: colours.quiet,
    },
    chipText: {
      color: colours.text,
      fontSize: TV_SIZES.text,
      lineHeight: TV_SIZES.text * LINE_RATIO,
      fontWeight: '600',
      fontVariant: ['tabular-nums'],
    },
    // As wide as the line, standing on its top.
    rail: { position: 'absolute', left: 0, right: 0, bottom: '100%', height: READOUT_HEIGHT },
    readout: {
      position: 'absolute',
      bottom: 0,
      width: READOUT_WIDTH,
      alignItems: 'center',
      gap: TV_SIZES.space2,
    },
    time: {
      color: colours.text,
      fontSize: HELD_TIME,
      lineHeight: HELD_TIME * LINE_RATIO,
      fontVariant: ['tabular-nums'],
    },
    stretch: {
      position: 'absolute',
      top: 0,
      bottom: 0,
      backgroundColor: colours.played,
      opacity: STRETCH_OPACITY,
    },
    half: {
      position: 'absolute',
      top: 0,
      bottom: 0,
      width: '50%',
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: TV_GUTTER,
    },
    leftHalf: { left: 0 },
    rightHalf: { right: 0 },
  }),
)
