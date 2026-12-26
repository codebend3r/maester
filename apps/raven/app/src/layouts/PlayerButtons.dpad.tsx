import { Icon } from '@raven/native'
import type { IconName } from '@raven/ui/iconDrawings'
import { type ComponentRef, type RefObject, useRef } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'

import { useFocusOnMount } from '@/layouts/focus'
import { Text } from '@/layouts/Text'
import { LINE_RATIO } from '@/layouts/textHeights'
import { CHIP_COLOURS } from '@/theme/appTheme'
import { TV_SIZES, tvSize } from '@/theme/tvSizes'
import { pictureStyles, useTheme } from '@/theme/useTheme'

/**
 * The d-pad player's own buttons, smaller than the pages' plates: clear over the picture until
 * the remote is on one, which fills it light with its drawing dark.
 */

// How large each of the transport's round buttons stands, its drawing, and Play or Pause's.
export const ROUND_SIZE = tvSize(52)
const ROUND_ICON = tvSize(26)
const LARGE_SIZE = tvSize(64)
const LARGE_ICON = tvSize(32)

// A skip's circle is drawn larger, to hold its seconds.
const SKIP_ICON = tvSize(38)
const SKIP_SECONDS_TEXT = tvSize(14)

const PILL_HEIGHT = tvSize(44)
const PILL_PADDING = tvSize(14)
const PILL_ICON = tvSize(22)
const PILL_TEXT = tvSize(18)

type InkOf = (isFocused: boolean) => string

// The colour a button's drawing and words wear, dark on the light fill while the remote is on it.
export const useInk = (): InkOf => {
  const text = useTheme((theme) => theme.overPicture.text)
  return (isFocused) => (isFocused ? CHIP_COLOURS.ink : text)
}

// A control's own view, for the player to move the remote's focus to it on purpose.
export type Focusable = RefObject<ComponentRef<typeof Pressable> | null>

type RoundButtonProps = {
  icon: IconName
  label: string
  onPress: () => void
  // The seconds a skip goes, set inside its circle.
  seconds?: number
  // Play or Pause, the one the row is built round.
  isLarge?: boolean
  isPreferred?: boolean
  onFocused?: () => void
  view?: Focusable
}

// One of the transport's buttons: a drawing alone, said by its label.
export const RoundButton = ({
  icon,
  label,
  onPress,
  seconds,
  isLarge = false,
  isPreferred = false,
  onFocused,
  view,
}: RoundButtonProps) => {
  const styles = useStyles()
  const inkOf = useInk()
  const plainSize = isLarge ? LARGE_ICON : ROUND_ICON
  return (
    <Pressable
      ref={view}
      accessibilityLabel={label}
      accessibilityRole="button"
      hasTVPreferredFocus={isPreferred}
      onFocus={onFocused}
      onPress={onPress}
      style={({ focused }) => [styles.round, isLarge && styles.large, focused && styles.focused]}
    >
      {({ focused }) => (
        <>
          <Icon
            colour={inkOf(focused)}
            isFocused={focused}
            name={icon}
            size={seconds === undefined ? plainSize : SKIP_ICON}
          />
          {seconds !== undefined && (
            <View style={styles.secondsSlot}>
              <Text style={[styles.seconds, { color: inkOf(focused) }]}>{String(seconds)}</Text>
            </View>
          )}
        </>
      )}
    </Pressable>
  )
}

type PillButtonProps = {
  text: string
  // What it is called aloud, where that is more than its words: "Audio: English 5.1".
  label?: string
  icon?: IconName
  onPress: () => void
  // On the player's glass, for one that stands over the picture away from the bar's shade.
  isOnGlass?: boolean
  // Asks for the remote as it is drawn, for a card that takes it.
  shouldFocusOnMount?: boolean
  view?: Focusable
}

// A button in words, with a drawing before them where it has one: a setting's pick, or Skip intro.
export const PillButton = ({
  text,
  label = text,
  icon,
  onPress,
  isOnGlass = false,
  shouldFocusOnMount = false,
  view: held,
}: PillButtonProps) => {
  const styles = useStyles()
  const inkOf = useInk()
  const own: Focusable = useRef(null)
  const view = held ?? own
  useFocusOnMount({ view, isAsked: shouldFocusOnMount })
  return (
    <Pressable
      ref={view}
      accessibilityLabel={label}
      accessibilityRole="button"
      onPress={onPress}
      style={({ focused }) => [styles.pill, isOnGlass && styles.glass, focused && styles.focused]}
    >
      {({ focused }) => (
        <>
          {icon !== undefined && (
            <Icon colour={inkOf(focused)} isFocused={focused} name={icon} size={PILL_ICON} />
          )}
          <Text numberOfLines={1} style={[styles.words, { color: inkOf(focused) }]}>
            {text}
          </Text>
        </>
      )}
    </Pressable>
  )
}

const useStyles = pictureStyles((colours) =>
  StyleSheet.create({
    round: {
      width: ROUND_SIZE,
      height: ROUND_SIZE,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: TV_SIZES.radiusPill,
    },
    large: { width: LARGE_SIZE, height: LARGE_SIZE },
    // Over the circle, a little under its middle, since its open top leaves the ring's weight low.
    secondsSlot: {
      ...StyleSheet.absoluteFill,
      alignItems: 'center',
      justifyContent: 'center',
      paddingTop: tvSize(4),
    },
    seconds: {
      fontSize: SKIP_SECONDS_TEXT,
      lineHeight: SKIP_SECONDS_TEXT * LINE_RATIO,
      fontWeight: 'bold',
    },
    pill: {
      flexDirection: 'row',
      flexShrink: 1,
      alignItems: 'center',
      gap: TV_SIZES.space1,
      height: PILL_HEIGHT,
      paddingHorizontal: PILL_PADDING,
      borderRadius: TV_SIZES.radiusPill,
    },
    glass: { backgroundColor: colours.quiet },
    focused: { backgroundColor: colours.text },
    words: { flexShrink: 1, fontSize: PILL_TEXT, lineHeight: PILL_TEXT * LINE_RATIO },
  }),
)
