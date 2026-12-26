import { Icon } from '@raven/native'
import type { IconName } from '@raven/ui/iconDrawings'
import { type ComponentRef, type ReactNode, type Ref, useRef } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'

import { openPickerSheet } from '@/layouts/Picker.touch'
import { SearchFade } from '@/layouts/SearchFade'
import { StreamingPill } from '@/layouts/StreamingPill.touch'
import { TouchBack } from '@/layouts/TouchBack'
import { isTabletClass } from '@/layouts/screenSizes'
import { useScreenClass } from '@/layouts/useScreenClass'
import { TOUCH_NAV_COPY } from '@/layouts/touchMenuKit'
import { useGoHome } from '@/layouts/useGoHome'
import { deviceKind } from '@/platform/devicePlatform'
import { DEVICE_KIND_TRAITS } from '@/platform/platform'
import { useAppPrefs, useThemeChoice } from '@/stores/appPrefs'
import { useDeviceTone } from '@/stores/deviceTone'
import { useTouchMenu } from '@/stores/touchMenu'
import { OPACITIES, SIZES } from '@/theme/appTheme'
import { themePickOf, themedStyles, useTheme } from '@/theme/useTheme'
import { APP_ICONS } from '@/theme/icons'

type NavButtonProps = {
  icon: IconName
  label: string
  onPress: () => void
  isRaised: boolean
  // Said as expanded or collapsed: a button that shows and hides something.
  isExpanded?: boolean
  ref?: Ref<ComponentRef<typeof Pressable>>
}

// An icon button of the header, as tall as a finger needs; raised, it sits on the picture's glass.
export const NavButton = ({ icon, label, onPress, isRaised, isExpanded, ref }: NavButtonProps) => {
  const styles = useStyles({ isOverPicture: isRaised })
  const text = useTheme((theme) => (isRaised ? theme.overPicture.text : theme.palette.text))
  return (
    <Pressable
      ref={ref}
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityState={isExpanded === undefined ? undefined : { expanded: isExpanded }}
      hitSlop={SIZES.space1}
      onPress={onPress}
      style={({ pressed }) => [styles.button, isRaised && styles.raised, pressed && styles.pressed]}
    >
      <Icon colour={text} name={icon} size={SIZES.textXl} />
    </Pressable>
  )
}

type NavPartProps = { isRaised: boolean }

type HomeButtonProps = NavPartProps

// Back to Home, taking the screens above it off the stack rather than stacking another.
const HomeButton = ({ isRaised }: HomeButtonProps) => {
  const goHome = useGoHome()
  return (
    <NavButton
      icon={APP_ICONS.home}
      isRaised={isRaised}
      label={TOUCH_NAV_COPY.home}
      onPress={goHome}
    />
  )
}

type MenuButtonProps = NavPartProps

// Slides the side menu out over the page.
const MenuButton = ({ isRaised }: MenuButtonProps) => {
  const open = useTouchMenu((menu) => menu.open)
  return (
    <NavButton
      icon={APP_ICONS.sidebar}
      isRaised={isRaised}
      label={TOUCH_NAV_COPY.menu}
      onPress={open}
    />
  )
}

type ThemeButtonProps = NavPartProps

/**
 * The theme swap, in the header's top right as the web's corner button is: it opens the system's
 * sheet of themes, a popover on an iPad, and wears the pick at once, keeping it on this device;
 * while Raven matches the device, as the theme for the scheme the device is in.
 */
const ThemeButton = ({ isRaised }: ThemeButtonProps) => {
  const button = useRef<ComponentRef<typeof Pressable>>(null)
  const choice = useThemeChoice()
  const tone = useDeviceTone((device) => device.tone)
  const change = useAppPrefs((prefs) => prefs.change)
  const { label, options, onChoose } = themePickOf({ choice, tone, change })
  return (
    <NavButton
      ref={button}
      icon={APP_ICONS.sun}
      isRaised={isRaised}
      label={TOUCH_NAV_COPY.theme}
      onPress={() =>
        openPickerSheet({ label, options, onChoose, anchor: button, isOverPicture: isRaised })
      }
    />
  )
}

type TouchNavProps = {
  // The way back; left out where there is nothing behind the page.
  onBack?: () => void
  // Drawn on the picture's dark glass, for where the header sits over a picture.
  isRaised?: boolean
  // Home itself: no Home button.
  isHome?: boolean
  // A search field for the pages that search: under the buttons, or between them on an iPad.
  search?: ReactNode
  // The page's own buttons, before the theme swap: a phone's library keeps its search box behind one.
  tools?: ReactNode
  // Whether the owner's header says how many people are streaming; Streams itself says so in its heading.
  hasStreaming?: boolean
}

/**
 * The header every touch page opens with, once for all of them: Back, Home and the menu at the
 * left, the owner's streaming pill and the theme swap at the right, and the search field where a
 * page has one: under them on a phone, and on an iPad in their row, between the menu button and the
 * theme swap. Home stays out of Home's own header; the player has its own chrome. An iPhone moves
 * by its tab bar, so only an iPad's header has the menu button.
 */
export const TouchNav = ({
  onBack,
  isRaised = false,
  isHome = false,
  search,
  tools,
  hasStreaming = true,
}: TouchNavProps) => {
  const styles = useStyles()
  const isTablet = isTabletClass(useScreenClass())
  const isInRow = !!search && isTablet
  return (
    <View style={styles.nav}>
      {search !== undefined && <SearchFade />}
      <View style={styles.bar}>
        <View style={styles.side}>
          {onBack !== undefined && <TouchBack isRaised={isRaised} onPress={onBack} />}
          {!isHome && <HomeButton isRaised={isRaised} />}
          {DEVICE_KIND_TRAITS[deviceKind()].hasSideMenu && <MenuButton isRaised={isRaised} />}
        </View>
        {isInRow && <View style={styles.inRow}>{search}</View>}
        <View style={styles.side}>
          {tools}
          {hasStreaming && <StreamingPill isRaised={isRaised} />}
          <ThemeButton isRaised={isRaised} />
        </View>
      </View>
      {!isInRow && search}
    </View>
  )
}

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    nav: { gap: SIZES.space2 },
    bar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: SIZES.space3,
    },
    inRow: { flex: 1 },
    side: { flexDirection: 'row', alignItems: 'center', gap: SIZES.space2 },
    button: {
      minWidth: SIZES.fieldHeight,
      minHeight: SIZES.fieldHeight,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: SIZES.radius,
    },
    raised: { backgroundColor: colours.raised },
    pressed: { opacity: OPACITIES.pressed },
  }),
)
