import {
  type SkipStep,
  TOUCH_HOLD_RATE,
  type TouchSide,
  formatDuration,
  skipLabelOf,
} from '@raven/core'
import { Icon } from '@raven/native'
import { PLAY_REPEAT_ICONS } from '@raven/ui/headless'
import type { IconName } from '@raven/ui/iconDrawings'
import { Animated, type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native'

import { PLAYER_COPY, type RepeatSaid, type Transport } from '@/layouts/playerKit'
import { SIDE_LOOKS } from '@/layouts/sideLooks'
import { Text, TEXT_VARIANTS } from '@/layouts/Text'
import { MARK_TIMINGS, useMarkFade } from '@/layouts/useMarkFade'
import type { ShownSkip } from '@/layouts/useSkipMark'
import { SIZES } from '@/theme/appTheme'
import { pictureStyles, useTheme } from '@/theme/useTheme'
import { APP_ICONS } from '@/theme/icons'

const MARK_ICON = 24
const PLAY_STATE_ICON = 40

/**
 * Where a mark stands: in the middle of an album's cover for a skip there, in the middle of the
 * picture's left or right half for a skip that way, or of its upper half for Repeat, which all
 * leave the picture's middle to the play state's mark, or along the top for a hold.
 */
const MARK_PLACES = {
  centre: 'centre',
  left: 'left',
  right: 'right',
  upper: 'upper',
  top: 'top',
} as const

type MarkPlace = (typeof MARK_PLACES)[keyof typeof MARK_PLACES]

// The half of the picture a skip's mark stands in, by its way.
const SIDE_PLACES = {
  [-1]: MARK_PLACES.left,
  [1]: MARK_PLACES.right,
} as const satisfies Record<TouchSide, MarkPlace>

type PictureMarkProps = {
  icon: IconName
  text: string
  // Where the video is, after the words, for a mark that stands while it moves.
  spot?: number
  label: string
  place: MarkPlace
  isFading: boolean
  // The safe area's padding, so the mark keeps clear of the screen's edges.
  sides: ViewStyle
}

// A mark on the player's glass over the picture or a cover. Said aloud as it appears.
const PictureMark = ({ icon, text, spot, label, place, isFading, sides }: PictureMarkProps) => {
  const styles = useStyles()
  const colour = useTheme((theme) => theme.overPicture.text)
  const { opacity, isGone } = useMarkFade({ isFading, timing: MARK_TIMINGS.mark })
  const slots = {
    [MARK_PLACES.centre]: styles.centre,
    [MARK_PLACES.left]: [styles.centre, styles.leftSlot],
    [MARK_PLACES.right]: [styles.centre, styles.rightSlot],
    [MARK_PLACES.upper]: [styles.centre, styles.upperSlot],
    [MARK_PLACES.top]: styles.top,
  } as const satisfies Record<MarkPlace, StyleProp<ViewStyle>>
  return (
    !isGone && (
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, sides, slots[place]]}>
        <Animated.View
          accessibilityLabel={label}
          accessibilityLiveRegion="polite"
          accessible
          style={[styles.mark, { opacity }]}
        >
          <Icon colour={colour} name={icon} size={MARK_ICON} />
          <Text style={styles.text}>{text}</Text>
          {spot !== undefined && (
            <Text style={styles.text} variant={TEXT_VARIANTS.display}>
              {formatDuration(spot)}
            </Text>
          )}
        </Animated.View>
      </View>
    )
  )
}

type SkipMarkProps = Pick<PictureMarkProps, 'sides'> & {
  step: SkipStep
  // Over the picture the mark stands in its way's half; over a cover, in the middle.
  isAtSide: boolean
}

/**
 * How far a skip went, "+10" beside its way's icon, standing a moment and fading: in the middle
 * of Now Playing's cover, or over the picture in the middle of the half its way points to. Key
 * it by the skip, so each starts afresh.
 */
export const SkipMark = ({ step, sides, isAtSide }: SkipMarkProps) => {
  const look = SIDE_LOOKS[step.direction]
  return (
    <PictureMark
      icon={look.icon}
      isFading
      label={look.skipped(step.seconds)}
      place={isAtSide ? SIDE_PLACES[step.direction] : MARK_PLACES.centre}
      sides={sides}
      text={skipLabelOf(step)}
    />
  )
}

type HoldMarkProps = Pick<PictureMarkProps, 'sides'> &
  Pick<Transport, 'position'> & { side: TouchSide }

// The speed a held finger plays at and where that has got to, along the top for as long as it is held.
const HoldMark = ({ side, position, sides }: HoldMarkProps) => (
  <PictureMark
    icon={SIDE_LOOKS[side].icon}
    isFading={false}
    label={SIDE_LOOKS[side].touched(TOUCH_HOLD_RATE)}
    place={MARK_PLACES.top}
    sides={sides}
    spot={position}
    text={PLAYER_COPY.rate(TOUCH_HOLD_RATE)}
  />
)

type RepeatMarkProps = Pick<PictureMarkProps, 'sides'> & { said: RepeatSaid }

// How Repeat was just set, or that the video plays again. Key it by its count, so each starts afresh.
const RepeatMark = ({ said, sides }: RepeatMarkProps) => (
  <PictureMark
    icon={PLAY_REPEAT_ICONS[said.setting]}
    isFading
    label={said.text}
    place={MARK_PLACES.upper}
    sides={sides}
    text={said.text}
  />
)

// What only the eye is told: kept from a screen reader, and out of a finger's way.
const SEEN_ONLY = {
  accessibilityElementsHidden: true,
  importantForAccessibility: 'no-hide-descendants',
  pointerEvents: 'none',
} as const

// What a test finds the play state's mark by, playing and paused.
export const PLAY_STATE_TEST_IDS = {
  playing: 'play-state-playing',
  paused: 'play-state-paused',
} as const

// The icon and test id the play state's mark wears, playing and paused: the bar's play or pause button's icon.
const PLAY_STATE_LOOKS = {
  playing: { icon: APP_ICONS.pause, testID: PLAY_STATE_TEST_IDS.playing },
  paused: { icon: APP_ICONS.play, testID: PLAY_STATE_TEST_IDS.paused },
} as const

type PlayStateMarkProps = { isPlaying: boolean }

/**
 * Whether the video plays or stands paused, in the middle of the picture, wearing the bar's play
 * or pause button's icon: the pause icon while it plays, the play icon while it is paused. The
 * chrome draws it inside its controls, so it shows and fades with them and nothing lies over a
 * video being watched. It says nothing aloud and takes no touch: the picture under it answers
 * the tap and names what it does.
 */
export const PlayStateMark = ({ isPlaying }: PlayStateMarkProps) => {
  const styles = useStyles()
  const colour = useTheme((theme) => theme.overPicture.text)
  const look = isPlaying ? PLAY_STATE_LOOKS.playing : PLAY_STATE_LOOKS.paused
  return (
    <View {...SEEN_ONLY} style={[StyleSheet.absoluteFill, styles.centre]} testID={look.testID}>
      <View style={styles.playState}>
        <Icon colour={colour} name={look.icon} size={PLAY_STATE_ICON} />
      </View>
    </View>
  )
}

// The half of the picture on each side: the left for back, the right for forward.
const HALF_STYLES = {
  [-1]: 'leftHalf',
  [1]: 'rightHalf',
} as const satisfies Record<TouchSide, string>

// How strongly the wash over a tapped half shows at its brightest, 0 to 1.
const AREA_WASH = 0.16

// How strongly the half under a held finger is washed, fainter than a tap's since it stays.
const HOLD_WASH = 0.12

// What a test finds the wash over a tapped half by, and over a held one.
export const TAP_AREA_TEST_ID = 'tap-area-flash'
export const HOLD_AREA_TEST_ID = 'hold-area'

type PictureHalfProps = { side: TouchSide }

/**
 * The half of the picture a double tap landed on, washed in the on-picture colour and gone 0.3
 * seconds after the tap, so the viewer sees where each way's taps go. It says nothing aloud: the skip's
 * mark does. Key it by the tap, so each starts afresh.
 */
export const TapAreaFlash = ({ side }: PictureHalfProps) => {
  const styles = useStyles()
  const { opacity, isGone } = useMarkFade({ isFading: true, timing: MARK_TIMINGS.area })
  return (
    !isGone && (
      <Animated.View
        {...SEEN_ONLY}
        style={[styles.area, styles[HALF_STYLES[side]], { opacity }]}
        testID={TAP_AREA_TEST_ID}
      >
        <View style={styles.wash} />
      </Animated.View>
    )
  )
}

// The half of the picture a finger is held on, washed for as long as it rests there. The hold's mark speaks for it.
const HoldArea = ({ side }: PictureHalfProps) => {
  const styles = useStyles()
  return (
    <View
      {...SEEN_ONLY}
      style={[styles.area, styles[HALF_STYLES[side]]]}
      testID={HOLD_AREA_TEST_ID}
    >
      <View style={[styles.wash, styles.heldWash]} />
    </View>
  )
}

/**
 * The key each mark is drawn afresh by. The wash and the skip's mark are siblings whose counts
 * both start at 1: a bare count would share a key, and React would draw the wash twice and never
 * take it away.
 */
const MARK_KEYS = {
  tap: (count: number) => `tap-${count}`,
  skip: (count: number) => `skip-${count}`,
  repeat: (count: number) => `repeat-${count}`,
} as const

// The last double tap's side, counted so the same side twice washes afresh.
export type ShownTap = { side: TouchSide; count: number }

type PictureMarksProps = Pick<PictureMarkProps, 'sides'> & {
  tapped: ShownTap | null
  skipped: ShownSkip | null
  said: RepeatSaid | null
  // The side a finger is held on; null while none is.
  held: TouchSide | null
  // Where the video is, in seconds; null while there is nothing to drive.
  position: number | null
}

// What the last tap, skip, change of Repeat and hold did, over the picture whether or not the controls show.
export const PictureMarks = ({
  tapped,
  skipped,
  said,
  held,
  position,
  sides,
}: PictureMarksProps) => (
  <>
    {tapped !== null && <TapAreaFlash key={MARK_KEYS.tap(tapped.count)} side={tapped.side} />}
    {skipped !== null && (
      <SkipMark isAtSide key={MARK_KEYS.skip(skipped.count)} sides={sides} step={skipped.step} />
    )}
    {said !== null && <RepeatMark key={MARK_KEYS.repeat(said.count)} said={said} sides={sides} />}
    {held !== null && position !== null && (
      <>
        <HoldArea side={held} />
        <HoldMark position={position} side={held} sides={sides} />
      </>
    )}
  </>
)

const useStyles = pictureStyles((colours) =>
  StyleSheet.create({
    centre: { alignItems: 'center', justifyContent: 'center' },
    leftSlot: { right: '50%' },
    rightSlot: { left: '50%' },
    upperSlot: { bottom: '50%' },
    top: { alignItems: 'center', justifyContent: 'flex-start' },
    // A round plate of the player's glass under the play state's icon.
    playState: {
      padding: SIZES.space4,
      borderRadius: SIZES.controlLarge,
      backgroundColor: colours.quiet,
    },
    area: { position: 'absolute', top: 0, bottom: 0, width: '50%' },
    leftHalf: { left: 0 },
    rightHalf: { right: 0 },
    wash: { flex: 1, backgroundColor: colours.text, opacity: AREA_WASH },
    heldWash: { opacity: HOLD_WASH },
    // The player's glass, as the buttons wear it.
    mark: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SIZES.space2,
      paddingVertical: SIZES.space2,
      paddingHorizontal: SIZES.space4,
      borderRadius: SIZES.controlLarge,
      backgroundColor: colours.quiet,
    },
    text: {
      color: colours.text,
      fontSize: SIZES.text,
      fontWeight: '600',
      fontVariant: ['tabular-nums'],
    },
  }),
)
