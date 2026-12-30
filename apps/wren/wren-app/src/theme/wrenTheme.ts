import { type WrenKitTokens, createWrenTheming } from '@raven/wren-native'
import { type ViewStyle, useWindowDimensions } from 'react-native'

import { useWrenPrefs } from '@/stores/wrenPrefs'
import {
  BREAKPOINTS,
  FONTS,
  FORM_FACTORS,
  type FormFactor,
  PHONE_HOLDS,
  type PhoneHold,
  RADIUS,
  SIZE,
  SPACE,
  type Shadow,
  TYPE,
} from '@/theme/wrenTokens'

export type { WrenTheme } from '@raven/wren-native'

type ShadowOfProps = { shadow: Shadow; color: string }

// A shadow from `SHADOWS` as React Native's style, in the theme's shadow colour.
export const shadowOf = ({ shadow, color }: ShadowOfProps): ViewStyle => ({
  shadowColor: color,
  shadowOffset: { width: 0, height: shadow.offsetY },
  shadowOpacity: 1,
  shadowRadius: shadow.radius,
  elevation: shadow.elevation,
})

// The shared kit's sizes on a phone and a tablet.
const KIT_TOKENS = {
  icon: { size: SIZE.icon, stroke: SIZE.stroke },
  chips: {
    tightGap: SPACE.s1,
    looseGap: SPACE.s2,
    radius: RADIUS.xs,
    edge: SIZE.hairline,
    dot: { size: SIZE.chipDot, radius: RADIUS.pill },
    label: { ...TYPE.small, fontFamily: FONTS.bodySemiBold },
    facts: TYPE.meta,
  },
} as const satisfies WrenKitTokens

/**
 * The device's scheme, the theme showing, `themedStyles` and the kit every Wren on React Native
 * draws alike (`WrenIcon`, `QualityChips`), over the theme choice this app's own prefs keep.
 */
export const { useSystemScheme, useWrenTheme, themedStyles, WrenIcon, QualityChips } =
  createWrenTheming({ useThemeChoice: useWrenPrefs, tokens: KIT_TOKENS })

// Whether the screen is a tablet's: its shortest side at least the tablet breakpoint.
const useIsTablet = (): boolean => {
  const { width, height } = useWindowDimensions()
  return Math.min(width, height) >= BREAKPOINTS.tablet
}

// The form factor of the screen showing; anything that differs by it is a map keyed by it.
export const useFormFactor = (): FormFactor =>
  useIsTablet() ? FORM_FACTORS.tablet : FORM_FACTORS.phone

// Whether the window is taller than it is wide, on a phone and a tablet alike.
export const useIsPortrait = (): boolean => {
  const { width, height } = useWindowDimensions()
  return height > width
}

// How a phone is held; a tablet is laid out as an upright one wherever it borrows a phone's layout.
export const usePhoneHold = (): PhoneHold => {
  const isTablet = useIsTablet()
  const isPortrait = useIsPortrait()
  return isTablet || isPortrait ? PHONE_HOLDS.upright : PHONE_HOLDS.sideways
}

type HeldStyles<Part extends string> = Record<Part, ViewStyle>

/**
 * Styles that differ by how the phone is held, as a hook that hands out the ones for now. Each hold
 * names the same parts, so one tree wears them all and nothing under it starts over as it turns.
 */
export const heldStyles =
  <Part extends string>(styles: Record<PhoneHold, HeldStyles<Part>>) =>
  (): HeldStyles<Part> =>
    styles[usePhoneHold()]
