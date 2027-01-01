import { Icon } from '@raven/native'
import { type ComponentRef, type RefObject, useRef } from 'react'
import { Pressable, type View } from 'react-native'

import {
  SETTINGS_TONES,
  type SettingsButtonFace,
  type SettingsMenuAction,
} from '@/layouts/settingsKit'
import { ROW_ICONS, useTouchLook, useTouchTones } from '@/layouts/settingsLook.touch'
import { Text } from '@/layouts/Text'
import { type SheetAnchor, showChoice } from '@/layouts/touchSheets'
import { SIZES } from '@/theme/appTheme'
import { APP_ICONS } from '@/theme/icons'
import { useTheme } from '@/theme/useTheme'

type RowButtonProps = SettingsButtonFace & { view?: RefObject<ComponentRef<typeof View> | null> }

// A row's button, at the row's end.
export const RowButton = ({
  text,
  name = text,
  tone = SETTINGS_TONES.plain,
  isDisabled = false,
  onPress,
  view,
}: RowButtonProps) => {
  const { styles } = useTouchLook()
  const tones = useTouchTones()
  return (
    <Pressable
      ref={view}
      accessibilityLabel={name}
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled }}
      disabled={isDisabled}
      hitSlop={SIZES.space0}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        tones[tone].button,
        pressed && styles.pressed,
        isDisabled && styles.off,
      ]}
    >
      <Text style={[styles.buttonText, tones[tone].text]}>{text}</Text>
    </Pressable>
  )
}

type OpenActionsProps = {
  title: string
  actions: readonly SettingsMenuAction[]
  anchor: SheetAnchor
}

// Opens the device's own sheet of what can be done, leaving out what cannot be done just now.
export const openActions = ({ title, actions, anchor }: OpenActionsProps): void =>
  showChoice({
    title,
    message: null,
    options: actions.flatMap(({ key, label, isDestructive, isDisabled = false, onPress }) =>
      isDisabled ? [] : [{ key, label, isDestructive, onPress }],
    ),
    isOverPicture: false,
    anchor,
  })

type RowMenuProps = { name: string; title: string; actions: readonly SettingsMenuAction[] }

// The three dots at a row's end, which open the rest of what can be done to it.
export const RowMenu = ({ name, title, actions }: RowMenuProps) => {
  const view = useRef<ComponentRef<typeof View>>(null)
  const muted = useTheme((theme) => theme.palette.muted)
  return (
    <RowIconButton
      colour={muted}
      icon={APP_ICONS.more}
      name={name}
      onPress={() => openActions({ title, actions, anchor: view })}
      view={view}
    />
  )
}

type RowIconButtonProps = {
  icon: typeof APP_ICONS.more | typeof APP_ICONS.close
  name: string
  colour: string
  onPress: () => void
  view?: RefObject<ComponentRef<typeof View> | null>
}

// An icon alone at a row's end, a finger wide.
export const RowIconButton = ({ icon, name, colour, onPress, view }: RowIconButtonProps) => {
  const { styles } = useTouchLook()
  return (
    <Pressable
      ref={view}
      accessibilityLabel={name}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [iconButton, pressed && styles.pressed]}
    >
      <Icon colour={colour} name={icon} size={ROW_ICONS.button} />
    </Pressable>
  )
}

const iconButton = {
  width: SIZES.fieldHeight,
  height: SIZES.fieldHeight,
  alignItems: 'center',
  justifyContent: 'center',
} as const
