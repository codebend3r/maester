import {
  type Hold,
  type StripFrame,
  filmStripOf,
  holdSpanOf,
  stripLeftOf,
  stripOpacityOf,
} from '@raven/core'
import { memo } from 'react'
import { Image, StyleSheet, View } from 'react-native'

import type { PlayerFrames } from '@/layouts/playerKit'
import { HoldSpeed, HoldTime } from '@/layouts/PlayerSeekMarks.dpad'
import { Text, TEXT_VARIANTS } from '@/layouts/Text'
import { LINE_RATIO } from '@/layouts/textHeights'
import { TV_SIZES, tvSize } from '@/theme/tvSizes'
import { pictureStyles } from '@/theme/useTheme'

// The frame a held key is on, wide and in the middle, and its smaller neighbours either side.
const MIDDLE_WIDTH = tvSize(600)
const SIDE_WIDTH = tvSize(312)
const FRAME_RATIO = 16 / 9

type StripTileProps = StripFrame & Pick<PlayerFrames, 'pictureOf'>

/**
 * One frame, kept by its number as the strip runs, so its picture is read once: unseen past the
 * strip's end, then shown as its turn comes.
 */
const StripTile = memo(({ index, place, isShown, pictureOf }: StripTileProps) => {
  const styles = useStyles()
  return (
    <View
      style={[
        styles.tile,
        place === 0 ? styles.middle : styles.side,
        {
          left: stripLeftOf({
            place,
            middle: MIDDLE_WIDTH,
            side: SIDE_WIDTH,
            gap: TV_SIZES.space4,
          }),
          opacity: stripOpacityOf({ place, isShown }),
        },
      ]}
    >
      <Image
        accessibilityIgnoresInvertColors
        fadeDuration={0}
        resizeMode="contain"
        source={pictureOf(index)}
        style={StyleSheet.absoluteFill}
      />
    </View>
  )
})
StripTile.displayName = 'StripTile'

type FilmStripProps = PlayerFrames & {
  hold: Hold
  // How far the line and what is under it reach up from the bottom of the screen, in points.
  foot: number
}

/**
 * A held left or right as a strip of the video's own frames over the line: the one the hold is on
 * large in the middle, two either side, and under them the time the video goes to, the speed and
 * how far it has gone.
 */
export const FilmStrip = ({ frames, pictureOf, hold, foot }: FilmStripProps) => {
  const styles = useStyles()
  return (
    <View pointerEvents="none" style={[styles.stage, { bottom: foot }]}>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={styles.strip}
      >
        <View style={styles.centre}>
          {filmStripOf({ frames, at: hold.at }).map(({ index, place, isShown }) => (
            <StripTile
              key={index}
              index={index}
              isShown={isShown}
              pictureOf={pictureOf}
              place={place}
            />
          ))}
        </View>
      </View>
      <View style={styles.words}>
        <HoldTime hold={hold} />
        <HoldSpeed hold={hold} />
        <Text numberOfLines={1} style={styles.span} variant={TEXT_VARIANTS.display}>
          {holdSpanOf(hold)}
        </Text>
      </View>
    </View>
  )
}

const useStyles = pictureStyles((colours) =>
  StyleSheet.create({
    stage: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      alignItems: 'center',
      justifyContent: 'center',
      gap: TV_SIZES.space4,
    },
    strip: { alignSelf: 'stretch', alignItems: 'center', height: MIDDLE_WIDTH / FRAME_RATIO },
    // A point of no width in the strip's middle, which every frame is placed from.
    centre: { width: 0, height: '100%' },
    tile: {
      position: 'absolute',
      aspectRatio: FRAME_RATIO,
      overflow: 'hidden',
      borderRadius: TV_SIZES.radius,
      backgroundColor: colours.ground,
    },
    middle: {
      top: 0,
      width: MIDDLE_WIDTH,
      borderWidth: TV_SIZES.tvFocusRing,
      borderColor: colours.text,
    },
    side: { top: (MIDDLE_WIDTH - SIDE_WIDTH) / FRAME_RATIO / 2, width: SIDE_WIDTH },
    words: { flexDirection: 'row', alignItems: 'center', gap: TV_SIZES.space4 },
    span: {
      color: colours.muted,
      fontSize: TV_SIZES.text,
      lineHeight: TV_SIZES.text * LINE_RATIO,
      fontVariant: ['tabular-nums'],
    },
  }),
)
