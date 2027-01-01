import { type SettingsStyles, TV_SCALE, settingsStylesFor } from '@/layouts/settingsStyles'
import { TV_SIZES, tvSize } from '@/theme/tvSizes'
import { StyleSheet } from 'react-native'

import { themedStyles } from '@/theme/useTheme'

const useTvStyles = themedStyles((colours) => settingsStylesFor({ scale: TV_SCALE, colours }))

// The chevron and the drawings at a row's end.
export const TV_ROW_ICON = tvSize(26)

type TvLook = { styles: SettingsStyles; scopeIcon: number; markIcon: number }

// Settings' styles on a TV, sized to its screen.
export const useTvLook = (): TvLook => ({
  styles: useTvStyles(),
  scopeIcon: tvSize(22),
  markIcon: tvSize(28),
})

/**
 * What a row wears while the remote is on it: its own rounded plate in the quiet fill inside a
 * ring of the text colour. The ring's room is kept clear the rest of the time, so nothing moves.
 */
export const useTvRowStyles = themedStyles((colours) =>
  StyleSheet.create({
    row: {
      paddingHorizontal: TV_SCALE.rowX - TV_SIZES.tvFocusRing,
      paddingVertical: TV_SCALE.rowY - TV_SIZES.tvFocusRing,
      borderWidth: TV_SIZES.tvFocusRing,
      borderColor: 'transparent',
      borderRadius: TV_SCALE.radius,
    },
    focused: { borderColor: colours.text, backgroundColor: colours.quiet },
  }),
)
