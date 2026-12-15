import { type WrenKitTokens, createWrenTheming } from '@raven/wren-native'
import { type ViewStyle, useWindowDimensions } from 'react-native'

import { useWrenPrefs } from '@/stores/wrenPrefs'
import {
  BREAKPOINTS,
  FONTS,
  FORM_FACTORS,
  type FormFactor,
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

// Whether a tablet is held upright, when its sidebar folds to a rail of icons.
export const useIsPortrait = (): boolean => {
  const { width, height } = useWindowDimensions()
  return height > width
}
