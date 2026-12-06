import { THEME_TONES, type ThemeTone } from '@raven/core'
import { Appearance, type ColorSchemeName } from 'react-native'

import { useDeviceTone } from '@/stores/deviceTone'
import { type WornTheme, followTheme } from '@/theme/useTheme'

// What `Appearance.setColorScheme` is told to take its override off and follow the device.
const DEVICE_LOOK = { follow: 'auto' } as const

type DeviceToneOfProps = { scheme: ColorSchemeName | null }

const deviceToneOf = ({ scheme }: DeviceToneOfProps): ThemeTone =>
  scheme === THEME_TONES.light ? THEME_TONES.light : THEME_TONES.dark

// Notes the scheme the system says, unless it is the tone raven set rather than the device's.
const noteDeviceTone = (scheme: ColorSchemeName | null) => {
  if (useDeviceTone.getState().isLookForced) return
  useDeviceTone.setState({ tone: deviceToneOf({ scheme }) })
}

/**
 * Keeps `useDeviceTone` in step with the system's scheme, read now and on each change, before
 * the stores are read so the first frame wears the scheme's theme. While Raven wears one theme
 * the system reports the tone raven set, so nothing is noted then: the tone kept is the device's
 * last own, and turning on Match device wears its theme at once, with no flash of the other.
 */
export const followDeviceTone = (): (() => void) => {
  noteDeviceTone(Appearance.getColorScheme())
  const subscription = Appearance.addChangeListener(({ colorScheme }) =>
    noteDeviceTone(colorScheme),
  )
  return () => subscription.remove()
}

/**
 * Has the system draw what it draws for raven (alerts, action sheets, keyboards, the TV's own
 * focused fields) light or dark as the theme's ground is, while Raven wears one theme. While it
 * matches the device the system follows the device, since an override would hide the device's
 * own scheme from raven; the theme for each scheme is usually of that scheme, and the sheets
 * raven opens still take the theme's tone (`touchSheets.ts`).
 */
const wearSystemLook = ({ theme, isMatchingDevice }: WornTheme) => {
  useDeviceTone.setState({ isLookForced: !isMatchingDevice })
  Appearance.setColorScheme(isMatchingDevice ? DEVICE_LOOK.follow : theme.tone)
}

// Follows the theme worn into the system's look; returns the way to stop.
export const followSystemLook = (): (() => void) => followTheme({ apply: wearSystemLook })
