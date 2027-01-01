import type { SettingsStyles } from '@/layouts/settingsStyles'
import {
  PHONE_SCALE,
  TABLET_SCALE,
  settingsStylesFor,
  settingsTonesFor,
} from '@/layouts/settingsStyles'
import { isTabletClass } from '@/layouts/screenSizes'
import { useScreenClass } from '@/layouts/useScreenClass'
import { themedStyles } from '@/theme/useTheme'

const usePhoneStyles = themedStyles((colours) => settingsStylesFor({ scale: PHONE_SCALE, colours }))

const useTabletStyles = themedStyles((colours) =>
  settingsStylesFor({ scale: TABLET_SCALE, colours }),
)

// The size of the mark before a row's words, and of the chevron after a value.
export const ROW_ICONS = { mark: 24, chevron: 16, button: 20 } as const

type TouchLook = {
  styles: SettingsStyles
  scale: typeof PHONE_SCALE | typeof TABLET_SCALE
  isTablet: boolean
  scopeIcon: number
  markIcon: number
}

// Settings' styles under the thumb: a phone's, or a tablet's where the window is one's width.
export const useTouchLook = (): TouchLook => {
  const isTablet = isTabletClass(useScreenClass())
  const phone = usePhoneStyles()
  const tablet = useTabletStyles()
  return {
    styles: isTablet ? tablet : phone,
    scale: isTablet ? TABLET_SCALE : PHONE_SCALE,
    isTablet,
    scopeIcon: 14,
    markIcon: ROW_ICONS.mark,
  }
}

// A row's buttons, in each of their tones.
export const useTouchTones = themedStyles(settingsTonesFor)
