import { PLAY_REPEATS } from '@raven/core'
import { Icon } from '@raven/native'
import { PLAY_REPEAT_ICONS, PLAY_REPEAT_NAMES } from '@raven/ui/headless'
import type { IconName } from '@raven/ui/iconDrawings'
import { type ComponentRef, type ReactNode, type Ref, useRef } from 'react'
import { Pressable, View, type ViewStyle } from 'react-native'

import { pickerLabelOf } from '@/layouts/gridKit'
import { type Hold, holdPropsOf } from '@/layouts/holdProps'
import { openPickerSheet } from '@/layouts/Picker.touch'
import { ICON_SIZES, REPEAT_RING, useTouchChromeStyles } from '@/layouts/PlayerChromeStyles.touch'
import {
  PLAYER_COPY,
  type RepeatControl,
  SKIP_ICONS,
  SKIP_SECONDS,
  type SkipDirection,
  type TrackPicker,
} from '@/layouts/playerKit'
import { Ring } from '@/layouts/Ring'
import { Text } from '@/layouts/Text'
import { type Palette, SIZES } from '@/theme/appTheme'
import { useTheme } from '@/theme/useTheme'

// The touch chrome's round buttons: one base, and what each draws on it.

// What a test finds the ring round Repeat by.
export const REPEAT_RING_TEST_ID = 'repeat-ring'

// How a round button's face is drawn: its icon alone, on the player's glass, lit while what it names is on, or solid.
export const BUTTON_FACES = { clear: 'clear', glass: 'glass', lit: 'lit', solid: 'solid' } as const

type ButtonFace = (typeof BUTTON_FACES)[keyof typeof BUTTON_FACES]

// The icon's colour on each face: dark on the two filled with the picture's text colour.
const FACE_INKS = {
  [BUTTON_FACES.clear]: 'text',
  [BUTTON_FACES.glass]: 'text',
  [BUTTON_FACES.lit]: 'ground',
  [BUTTON_FACES.solid]: 'ground',
} as const satisfies Record<ButtonFace, keyof Palette>

type RoundButtonProps = {
  // Where a sheet it opens is anchored.
  ref?: Ref<ComponentRef<typeof View>>
  label: string
  face?: ButtonFace
  onPress: () => void
  // A second way the button is used, by holding it; the screen reader offers it as an action.
  hold?: Hold
  children: ReactNode
}

// A round button a finger wide, said aloud by its label.
const RoundButton = ({
  ref,
  label,
  face = BUTTON_FACES.clear,
  onPress,
  hold,
  children,
}: RoundButtonProps) => {
  const styles = useTouchChromeStyles()
  const faces = {
    [BUTTON_FACES.clear]: null,
    [BUTTON_FACES.glass]: styles.glass,
    [BUTTON_FACES.lit]: styles.lit,
    [BUTTON_FACES.solid]: styles.solid,
  } as const satisfies Record<ButtonFace, ViewStyle | null>
  return (
    <Pressable
      {...holdPropsOf(hold)}
      ref={ref}
      accessibilityLabel={label}
      accessibilityRole="button"
      hitSlop={SIZES.space1}
      onPress={onPress}
      style={({ pressed }) => [styles.round, faces[face], pressed && styles.pressed]}
    >
      {children}
    </Pressable>
  )
}

type IconButtonProps = Omit<RoundButtonProps, 'children'> & {
  icon: IconName
  size: number
  // What is drawn round the icon, under it.
  children?: ReactNode
}

// A round button wearing only the web's icon for it.
export const IconButton = ({
  icon,
  size,
  face = BUTTON_FACES.clear,
  children,
  ...button
}: IconButtonProps) => {
  const colours = useTheme((theme) => theme.overPicture)
  return (
    <RoundButton {...button} face={face}>
      {children}
      <Icon colour={colours[FACE_INKS[face]]} name={icon} size={size} />
    </RoundButton>
  )
}

type SkipButtonProps = { direction: SkipDirection; label: string; onPress: () => void }

// A skip as Plex draws it: a circle open at the top with an arrowhead, the seconds set inside.
export const SkipButton = ({ direction, label, onPress }: SkipButtonProps) => {
  const styles = useTouchChromeStyles()
  const colour = useTheme((theme) => theme.overPicture.text)
  return (
    <RoundButton label={label} onPress={onPress}>
      <View style={styles.skipIcon}>
        <Icon colour={colour} name={SKIP_ICONS[direction]} size={ICON_SIZES.skip} />
        <Text style={styles.skipSeconds}>{String(SKIP_SECONDS)}</Text>
      </View>
    </RoundButton>
  )
}

type PickerButtonProps = { icon: IconName; label: string; picker: TrackPicker }

// A track picker as a glass icon, said with its choice, opening the system's dark sheet beside it.
export const PickerButton = ({ icon, label, picker }: PickerButtonProps) => {
  const anchor = useRef<ComponentRef<typeof View>>(null)
  const props = { ...picker, label, isOverPicture: true }
  return (
    <IconButton
      ref={anchor}
      face={BUTTON_FACES.glass}
      icon={icon}
      label={pickerLabelOf(props)}
      onPress={() => openPickerSheet({ ...props, anchor })}
      size={ICON_SIZES.pill}
    />
  )
}

type RepeatButtonProps = { repeat: RepeatControl }

/**
 * Whether the video plays again when it ends, as a glass icon said with how it is set: each press
 * steps off, once, always. Lit while it is on, with a ring round it that fills over the video's
 * last seconds, as the web player's.
 */
export const RepeatButton = ({ repeat }: RepeatButtonProps) => {
  const styles = useTouchChromeStyles()
  const colours = useTheme((theme) => theme.overPicture)
  return (
    <IconButton
      face={repeat.setting === PLAY_REPEATS.off ? BUTTON_FACES.glass : BUTTON_FACES.lit}
      icon={PLAY_REPEAT_ICONS[repeat.setting]}
      label={PLAYER_COPY.repeat(PLAY_REPEAT_NAMES[repeat.setting])}
      onPress={repeat.onStep}
      size={ICON_SIZES.pill}
    >
      {repeat.countdown !== null && (
        <View pointerEvents="none" style={styles.repeatRing} testID={REPEAT_RING_TEST_ID}>
          <Ring
            arc={colours.text}
            line={REPEAT_RING.line}
            share={repeat.countdown}
            size={REPEAT_RING.size}
            track={colours.track}
          />
        </View>
      )}
    </IconButton>
  )
}
