import { type SkipStep, TOUCH_HOLD_RATE, type TouchSide } from '@raven/core'
import { Icon } from '@raven/native'
import type { IconName } from '@raven/ui/iconDrawings'
import { Animated, type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native'

import { PLAYER_COPY } from '@/layouts/playerKit'
import { Text } from '@/layouts/Text'
import { MARK_TIMINGS, useMarkFade } from '@/layouts/useMarkFade'
import { SIZES } from '@/theme/appTheme'
import { pictureStyles, useTheme } from '@/theme/useTheme'
import { APP_ICONS } from '@/theme/icons'

const MARK_ICON = 24
const PLAY_STATE_ICON = 40

/**
 * Where a mark stands: in the middle of an album's cover for a skip there, in the middle of the
 * picture's left or right half for a skip that way, which leaves the picture's middle to the
 * play state's mark, or along the top for a hold.
 */
const MARK_PLACES = { centre: 'centre', left: 'left', right: 'right', top: 'top' } as const

type MarkPlace = (typeof MARK_PLACES)[keyof typeof MARK_PLACES]

type SideLook = {
  icon: IconName
  // What a skip that way is called aloud, by its seconds.
  skipped: (seconds: number) => string
  // What a finger held on that side is called aloud, by its speed.
  held: (rate: number) => string
}

// Each side of the picture as its marks show it: back on the left, forward on the right.
const SIDE_LOOKS = {
  [-1]: {
    icon: APP_ICONS.rewind,
    skipped: PLAYER_COPY.back,
    held: PLAYER_COPY.holdBack,
  },
  [1]: {
    icon: APP_ICONS.forward,
    skipped: PLAYER_COPY.forward,
    held: PLAYER_COPY.holdForward,
  },
} as const satisfies Record<TouchSide, SideLook>

// The half of the picture a skip's mark stands in, by its way.
const SIDE_PLACES = {
  [-1]: MARK_PLACES.left,
  [1]: MARK_PLACES.right,
} as const satisfies Record<TouchSide, MarkPlace>

type PictureMarkProps = {
  icon: IconName
  text: string
  label: string
  place: MarkPlace
  isFading: boolean
  // The safe area's padding, so the mark keeps clear of the screen's edges.
  sides: ViewStyle
}

// A mark on the player's glass over the picture or a cover. Said aloud as it appears.
const PictureMark = ({ icon, text, label, place, isFading, sides }: PictureMarkProps) => {
  const styles = useStyles()
  const colour = useTheme((theme) => theme.overPicture.text)
  const { opacity, isGone } = useMarkFade({ isFading, timing: MARK_TIMINGS.mark })
  const slots = {
    [MARK_PLACES.centre]: styles.centre,
    [MARK_PLACES.left]: [styles.centre, styles.leftSlot],
    [MARK_PLACES.right]: [styles.centre, styles.rightSlot],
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
 * How far a skip went, "10s" beside its way's icon, standing a moment and fading: in the middle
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
      text={PLAYER_COPY.seconds(step.seconds)}
    />
  )
}

type HoldMarkProps = Pick<PictureMarkProps, 'sides'> & { side: TouchSide }

// The speed a held finger plays at, along the top for as long as it is held.
export const HoldMark = ({ side, sides }: HoldMarkProps) => (
  <PictureMark
    icon={SIDE_LOOKS[side].icon}
    isFading={false}
    label={SIDE_LOOKS[side].held(TOUCH_HOLD_RATE)}
    place={MARK_PLACES.top}
    sides={sides}
    text={PLAYER_COPY.rate(TOUCH_HOLD_RATE)}
  />
)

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
 * or pause button's icon: the pause icon while it plays, the play icon while it is paused. The chrome draws it inside its controls, so it shows
 * and fades with them and nothing lies over a video being watched. It says nothing aloud and
 * takes no touch: the picture under it answers the tap and names what it does.
 */
export const PlayStateMark = ({ isPlaying }: PlayStateMarkProps) => {
  const styles = useStyles()
  const colour = useTheme((theme) => theme.overPicture.text)
  const look = isPlaying ? PLAY_STATE_LOOKS.playing : PLAY_STATE_LOOKS.paused
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, styles.centre]}
      testID={look.testID}
    >
      <View style={styles.playState}>
        <Icon colour={colour} name={look.icon} size={PLAY_STATE_ICON} />
      </View>
    </View>
  )
}

// How strongly the wash over a tapped half shows at its brightest, 0 to 1.
const AREA_WASH = 0.16

// What a test finds the wash over a tapped half by.
export const TAP_AREA_TEST_ID = 'tap-area-flash'

type TapAreaFlashProps = { side: TouchSide }

/**
 * The half of the picture a double tap landed on, washed in the on-picture colour and gone 0.3
 * seconds after the tap, so the viewer sees where each way's taps go. It says nothing aloud: the skip's
 * mark does. Key it by the tap, so each starts afresh.
 */
export const TapAreaFlash = ({ side }: TapAreaFlashProps) => {
  const styles = useStyles()
  const { opacity, isGone } = useMarkFade({ isFading: true, timing: MARK_TIMINGS.area })
  // The left half for back, the right for forward.
  const halves = {
    [-1]: styles.leftHalf,
    [1]: styles.rightHalf,
  } as const satisfies Record<TouchSide, ViewStyle>
  return (
    !isGone && (
      <Animated.View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        pointerEvents="none"
        style={[styles.area, halves[side], { opacity }]}
        testID={TAP_AREA_TEST_ID}
      >
        <View style={styles.wash} />
      </Animated.View>
    )
  )
}

const useStyles = pictureStyles((colours) =>
  StyleSheet.create({
    centre: { alignItems: 'center', justifyContent: 'center' },
    leftSlot: { right: '50%' },
    rightSlot: { left: '50%' },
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
