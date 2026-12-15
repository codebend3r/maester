import {
  type ColorScheme,
  type Palette,
  THEME_SCHEMES,
  type ThemeChoice,
  WREN_PALETTES,
  WREN_THEMES,
  type WrenThemeName,
  systemSchemeOf,
  themeFor,
} from '@raven/wren'
import {
  type ImageStyle,
  StyleSheet,
  type TextStyle,
  type ViewStyle,
  useColorScheme,
} from 'react-native'

import type { WrenKitTokens } from '@/theme/kitTokens'
import { createQualityChips } from '@/ui/QualityChips'
import { createWrenIcon } from '@/ui/WrenIcon'

// What a screen paints with: the theme showing, its scheme and its palette.
export type WrenTheme = { name: WrenThemeName; scheme: ColorScheme; colors: Palette }

const themeOf = (name: WrenThemeName): WrenTheme => ({
  name,
  scheme: THEME_SCHEMES[name],
  colors: WREN_PALETTES[name],
})

const THEMES = {
  [WREN_THEMES.night]: themeOf(WREN_THEMES.night),
  [WREN_THEMES.paper]: themeOf(WREN_THEMES.paper),
  [WREN_THEMES.garnet]: themeOf(WREN_THEMES.garnet),
  [WREN_THEMES.blush]: themeOf(WREN_THEMES.blush),
  [WREN_THEMES.mint]: themeOf(WREN_THEMES.mint),
  [WREN_THEMES.dracula]: themeOf(WREN_THEMES.dracula),
  [WREN_THEMES.midnight]: themeOf(WREN_THEMES.midnight),
  [WREN_THEMES.banana]: themeOf(WREN_THEMES.banana),
  [WREN_THEMES.ember]: themeOf(WREN_THEMES.ember),
  [WREN_THEMES.lilac]: themeOf(WREN_THEMES.lilac),
  [WREN_THEMES.sky]: themeOf(WREN_THEMES.sky),
} as const satisfies Record<WrenThemeName, WrenTheme>

type NamedStyles = Record<string, ViewStyle | TextStyle | ImageStyle>

type StyleFactory<S extends NamedStyles> = (theme: WrenTheme) => S

// A component's styles for every theme, as a hook handing back the sheet for the theme showing.
export type ThemedStyles = <S extends NamedStyles>(factory: StyleFactory<S>) => () => Readonly<S>

/**
 * Reads the app's theme choice through a selector, as a zustand store's hook does, so a
 * component redraws only when what it selects changes.
 */
type ThemeChoiceReader = <Selected>(selector: (choice: ThemeChoice) => Selected) => Selected

type CreateWrenThemingProps = {
  useThemeChoice: ThemeChoiceReader
  // The app's sizes for the kit drawn here, the pieces every Wren draws alike.
  tokens: WrenKitTokens
}

// The device's scheme now, followed as it changes: which of Settings' two slots is showing.
const useSystemScheme = (): ColorScheme => systemSchemeOf(useColorScheme())

/**
 * The theme hooks of an app, over the theme choice its own prefs keep: the device's scheme,
 * the theme showing, and `themedStyles`, a component's styles for every theme, each made the
 * first time its theme shows and kept. The hook `themedStyles` returns hands back the sheet
 * for the theme showing, so a component re-renders with another when the theme changes and
 * nothing is rebuilt. With them come the kit every Wren draws alike, at the app's `tokens`:
 * `WrenIcon` and `QualityChips`.
 */
export const createWrenTheming = ({ useThemeChoice, tokens }: CreateWrenThemingProps) => {
  // The name of the theme Wren draws in now, following Settings' Appearance and the device.
  const useThemeName = (): WrenThemeName => {
    const scheme = useSystemScheme()
    return useThemeChoice((choice) => themeFor({ choice, tone: scheme }))
  }

  const useWrenTheme = (): WrenTheme => THEMES[useThemeName()]

  const themedStyles: ThemedStyles = <S extends NamedStyles>(factory: StyleFactory<S>) => {
    const sheets = new Map<WrenThemeName, Readonly<S>>()
    const sheetOf = (name: WrenThemeName): Readonly<S> => {
      const kept = sheets.get(name)
      if (kept !== undefined) return kept
      const made = StyleSheet.create(factory(THEMES[name]))
      sheets.set(name, made)
      return made
    }
    return (): Readonly<S> => sheetOf(useThemeName())
  }

  const WrenIcon = createWrenIcon(tokens.icon)
  const QualityChips = createQualityChips({ themedStyles, useWrenTheme, tokens: tokens.chips })

  return { useSystemScheme, useWrenTheme, themedStyles, WrenIcon, QualityChips }
}
