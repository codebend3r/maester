import { Icon } from '@raven/native'
import type { IconName } from '@raven/ui/iconDrawings'
import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'

import { PickerList, usePickerList } from '@/layouts/Picker.focus'
import { MENU_FOOT } from '@/layouts/shelfKit'
import { MENU_ICON, useRowFocus } from '@/layouts/SideMenuRow.focus'
import { Text } from '@/layouts/Text'
import { useAppPrefs, useThemeChoice } from '@/stores/appPrefs'
import { useDeviceTone } from '@/stores/deviceTone'
import { useSideMenu } from '@/stores/sideMenu'
import { APP_ICONS } from '@/theme/icons'
import { TV_SIZES, tvSize } from '@/theme/tvSizes'
import { themePickOf, themedStyles, useTheme } from '@/theme/useTheme'

// The foot's two buttons that are icons alone.
const FOOT_KEYS = { theme: 'theme', pin: 'pin' } as const

type FootKey = (typeof FOOT_KEYS)[keyof typeof FOOT_KEYS]

type FootButtonProps = {
  icon: IconName
  label: string
  onPress: () => void
  // The remote came onto the button, and left it.
  onEnter: () => void
  onLeave: () => void
}

// A button of the foot: its icon alone, square, named over the foot while the remote is on it.
const FootButton = ({ icon, label, onPress, onEnter, onLeave }: FootButtonProps) => {
  const { onFocus, onBlur } = useRowFocus()
  const text = useTheme((theme) => theme.palette.text)
  const styles = useStyles()
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="link"
      onBlur={() => {
        onBlur()
        onLeave()
      }}
      onFocus={() => {
        onFocus()
        onEnter()
      }}
      onPress={onPress}
      style={({ focused }) => [styles.footButton, focused && styles.focused]}
    >
      {({ focused }) => <Icon colour={text} isFocused={focused} name={icon} size={MENU_ICON} />}
    </Pressable>
  )
}

/**
 * The theme and the pin beside Settings, in the open menu. The theme's button is named for the
 * theme worn and opens the TV's picker list over the screen, focus on that theme: picking one
 * wears it at once and keeps it on this device, as Settings' choice does; while Raven matches the
 * device, as the theme for the scheme the TV is in. The pin keeps the menu open, or folds it away.
 * The one the remote is on says its name over the foot, laid over the list so nothing moves.
 */
export const FootButtons = () => {
  const [on, setOn] = useState<FootKey | null>(null)
  const isPinned = useSideMenu((menu) => menu.isPinned)
  const toggle = useSideMenu((menu) => menu.toggle)
  const choice = useThemeChoice()
  const tone = useDeviceTone((device) => device.tone)
  const change = useAppPrefs((prefs) => prefs.change)
  const { open, label, list } = usePickerList(themePickOf({ choice, tone, change }))
  const styles = useStyles()
  const labels = {
    [FOOT_KEYS.theme]: label,
    [FOOT_KEYS.pin]: isPinned ? MENU_FOOT.unpin : MENU_FOOT.pin,
  } as const satisfies Record<FootKey, string>
  // The remote may reach the next button before it is said to have left this one.
  const leave = (key: FootKey) => setOn((held) => (held === key ? null : held))
  return (
    <>
      <FootButton
        icon={APP_ICONS.sun}
        label={labels.theme}
        onEnter={() => setOn(FOOT_KEYS.theme)}
        onLeave={() => leave(FOOT_KEYS.theme)}
        onPress={open}
      />
      <FootButton
        icon={APP_ICONS.sidebar}
        label={labels.pin}
        onEnter={() => setOn(FOOT_KEYS.pin)}
        onLeave={() => leave(FOOT_KEYS.pin)}
        onPress={toggle}
      />
      {on !== null && (
        <View aria-hidden style={styles.hint}>
          <Text numberOfLines={1} style={styles.hintText}>
            {labels[on]}
          </Text>
        </View>
      )}
      <PickerList {...list} />
    </>
  )
}

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    footButton: {
      alignItems: 'center',
      justifyContent: 'center',
      width: tvSize(52),
      height: TV_SIZES.space6,
      borderColor: 'transparent',
      borderRadius: TV_SIZES.radius,
      borderWidth: TV_SIZES.tvFocusRing,
    },
    hint: {
      position: 'absolute',
      right: 0,
      bottom: '100%',
      borderRadius: TV_SIZES.radius,
      backgroundColor: colours.text,
      paddingHorizontal: TV_SIZES.space2,
      paddingVertical: TV_SIZES.space0,
    },
    hintText: { color: colours.raised, fontSize: TV_SIZES.textSm },
    focused: { borderColor: colours.text, backgroundColor: colours.quiet },
  }),
)
