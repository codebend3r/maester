import {
  type PickedThemes,
  type ThemeChoice,
  type ThemeId,
  type ThemeTone,
  isMatchingDevice,
  themeFor,
  withThemePicked,
} from '@raven/core'
import { themePickerLabelOf } from '@raven/ui/headless'

import { type AppPrefsValues, useAppPrefs } from '@/stores/appPrefs'
import { useDeviceTone } from '@/stores/deviceTone'
import { APP_THEMES, type AppTheme, type Palette, appThemeOf } from '@/theme/appTheme'
import { THEME_PICKER } from '@/theme/themeOptions'

type WornThemeOfProps = { prefs: AppPrefsValues; tone: ThemeTone }

// The theme a choice asks for while the device is `tone`: the one theme, or that scheme's own.
const wornThemeOf = ({ prefs, tone }: WornThemeOfProps): AppTheme =>
  appThemeOf(themeFor({ choice: prefs, tone }))

/**
 * The theme this device wears, read through `selector`: Settings' choice in `useAppPrefs`, and
 * while it matches the device, the device's scheme in `useDeviceTone`, so a new pick or the
 * device going light or dark repaints every screen at once. Each theme is one object for good,
 * so a selector that answers its palette or tone re-renders only when the theme changes.
 */
export const useTheme = <T>(selector: (theme: AppTheme) => T): T => {
  const tone = useDeviceTone((device) => device.tone)
  return useAppPrefs((prefs) => selector(wornThemeOf({ prefs, tone })))
}

// A theme picker, as a `SettingsChoice` or a picker takes it.
type ThemePick = {
  label: string
  options: typeof THEME_PICKER.options
  value: ThemeId
  onChoose: (theme: ThemeId) => void
}

type ThemePickOfProps = {
  choice: ThemeChoice
  // The scheme the pick is for while Raven matches the device; the one theme ignores it.
  tone: ThemeTone
  change: (picked: PickedThemes<ThemeId>) => void
}

/**
 * A theme picker for a scheme: the one theme, or while Raven matches the device the theme for
 * `tone`, named so. Given the device's scheme it picks the theme worn now, as the touch header's
 * swap and a TV's theme row do; Settings hands it each scheme its mode shows.
 */
export const themePickOf = ({ choice, tone, change }: ThemePickOfProps): ThemePick => ({
  label: themePickerLabelOf({ choice, tone }),
  options: THEME_PICKER.options,
  value: themeFor({ choice, tone }),
  onChoose: (theme) => change(withThemePicked({ choice, tone, theme })),
})

// Where a layout is drawn: on the page, in the theme's colours, or over the video.
type Ground = {
  // Over the video: the player's dark glass and on-picture text, the same in every theme.
  isOverPicture?: boolean
}

/**
 * A layout's styles made once for every theme, on the page and over the video, as the module
 * loads, and the hook that hands back the set for the theme worn now (`isOverPicture` for a part
 * drawn over the video, as the web's player keeps one dark look). `build` reads its colours from
 * the palette it is given, never from a constant, so no style is left in another theme's colours.
 */
export const themedStyles = <T>(build: (palette: Palette) => T): ((ground?: Ground) => T) => {
  const sheets = new Map(
    APP_THEMES.flatMap((theme) =>
      [theme.palette, theme.overPicture].map((palette) => [palette, build(palette)] as const),
    ),
  )
  // A palette outside the themes' (none today) is built once and kept, never rebuilt each render.
  const sheetOf = (palette: Palette): T => {
    const kept = sheets.get(palette)
    if (kept !== undefined) return kept
    const built = build(palette)
    sheets.set(palette, built)
    return built
  }
  const useThemedStyles = ({ isOverPicture = false }: Ground = {}): T =>
    sheetOf(useTheme((theme) => (isOverPicture ? theme.overPicture : theme.palette)))
  return useThemedStyles
}

const OVER_PICTURE: Ground = { isOverPicture: true }

/**
 * `themedStyles` for what is only ever drawn over the video (the player's chrome, its captions,
 * the TV's notice in its place): the hook hands back the set built from the `overPicture`
 * palette, so its ground, text, glass and track are the web player's in every theme.
 */
export const pictureStyles = <T>(build: (palette: Palette) => T): (() => T) => {
  const useThemedStyles = themedStyles(build)
  const usePictureStyles = (): T => useThemedStyles(OVER_PICTURE)
  return usePictureStyles
}

// The theme worn now, for code that runs outside a render, as a press does.
export const themeNow = (): AppTheme =>
  wornThemeOf({ prefs: useAppPrefs.getState(), tone: useDeviceTone.getState().tone })

// What the system is told: the theme worn, and whether raven leaves its look to the device.
export type WornTheme = { theme: AppTheme; isMatchingDevice: boolean }

const wornNow = (): WornTheme => ({
  theme: themeNow(),
  isMatchingDevice: isMatchingDevice(useAppPrefs.getState()),
})

type FollowThemeProps = { apply: (worn: WornTheme) => void }

/**
 * Hands what is worn now to `apply`, then each change of it, by a pick, a change of mode or
 * the device going light or dark while raven matches it, for what React does not draw: the
 * system's own light or dark look. Returns the way to stop.
 */
export const followTheme = ({ apply }: FollowThemeProps): (() => void) => {
  let applied = wornNow()
  apply(applied)
  const onChange = () => {
    const worn = wornNow()
    if (worn.theme === applied.theme && worn.isMatchingDevice === applied.isMatchingDevice) return
    applied = worn
    apply(worn)
  }
  const stopPrefs = useAppPrefs.subscribe(onChange)
  const stopTone = useDeviceTone.subscribe(onChange)
  return () => {
    stopPrefs()
    stopTone()
  }
}
