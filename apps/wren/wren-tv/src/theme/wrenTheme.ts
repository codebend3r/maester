import { type WrenKitTokens, createWrenTheming } from '@raven/wren-native'

import { useWrenPrefs } from '@/stores/wrenPrefs'
import { FONTS } from '@/theme/tvFonts'
import { RADIUS, SIZE, SPACE, TYPE } from '@/theme/tvTokens'

export type { WrenTheme } from '@raven/wren-native'

// The shared kit's sizes on a TV, made for the sofa.
const KIT_TOKENS = {
  // The handoff's line width, in the drawing's own 24 unit box, so it scales with the icon.
  icon: { size: SIZE.icon, stroke: 1.75 },
  chips: {
    tightGap: SPACE.s1,
    looseGap: SPACE.s2,
    radius: RADIUS.thumb,
    edge: SIZE.focusRing / 2,
    dot: { size: SIZE.chipDot, radius: RADIUS.pill },
    label: { ...TYPE.meta, fontFamily: FONTS.bodySemiBold },
    facts: TYPE.meta,
  },
} as const satisfies WrenKitTokens

/**
 * The TV's scheme, the theme showing, `themedStyles` and the kit every Wren on React Native
 * draws alike (`WrenIcon`, `QualityChips`), over the theme choice the TV's own prefs keep.
 */
export const { useSystemScheme, useWrenTheme, themedStyles, WrenIcon, QualityChips } =
  createWrenTheming({ useThemeChoice: useWrenPrefs, tokens: KIT_TOKENS })
