import {
  THEME_MODES,
  type ThemeChoiceOver,
  isRecord,
  isThemeMode,
  oneOf,
  themeChoiceModel,
} from '@raven/core'

// The themes Wren wears, by the name the preferences keep and the page's `data-theme` says.
export const WREN_THEMES = {
  night: 'night',
  paper: 'paper',
  garnet: 'garnet',
  blush: 'blush',
  mint: 'mint',
  dracula: 'dracula',
  midnight: 'midnight',
  banana: 'banana',
  ember: 'ember',
  lilac: 'lilac',
  sky: 'sky',
} as const

export type WrenThemeName = (typeof WREN_THEMES)[keyof typeof WREN_THEMES]

const isWrenThemeName = oneOf(Object.values(WREN_THEMES))

// Whether a ground is dark or light: what the system reports, and what each theme is.
export const COLOR_SCHEMES = { dark: 'dark', light: 'light' } as const

export type ColorScheme = (typeof COLOR_SCHEMES)[keyof typeof COLOR_SCHEMES]

const isColorScheme = oneOf(Object.values(COLOR_SCHEMES))

// Each theme's scheme: how the system draws its own parts over it, and which ink the logo takes.
export const THEME_SCHEMES = {
  [WREN_THEMES.night]: COLOR_SCHEMES.dark,
  [WREN_THEMES.paper]: COLOR_SCHEMES.light,
  [WREN_THEMES.garnet]: COLOR_SCHEMES.dark,
  [WREN_THEMES.blush]: COLOR_SCHEMES.light,
  [WREN_THEMES.mint]: COLOR_SCHEMES.light,
  [WREN_THEMES.dracula]: COLOR_SCHEMES.dark,
  [WREN_THEMES.midnight]: COLOR_SCHEMES.dark,
  [WREN_THEMES.banana]: COLOR_SCHEMES.light,
  [WREN_THEMES.ember]: COLOR_SCHEMES.dark,
  [WREN_THEMES.lilac]: COLOR_SCHEMES.light,
  [WREN_THEMES.sky]: COLOR_SCHEMES.light,
} as const satisfies Record<WrenThemeName, ColorScheme>

export { THEME_MODES, type ThemeMode, themeChoiceIn } from '@raven/core'

// What Settings' Appearance keeps: the mode, the one theme, and the theme for each scheme.
export type ThemeChoice = ThemeChoiceOver<WrenThemeName>

// A first run: Paper while the device is light, Night while it is dark.
export const DEFAULT_THEME_CHOICE: ThemeChoice = {
  themeMode: THEME_MODES.system,
  theme: WREN_THEMES.night,
  lightTheme: WREN_THEMES.paper,
  darkTheme: WREN_THEMES.night,
}

const model = themeChoiceModel({ isId: isWrenThemeName, defaults: DEFAULT_THEME_CHOICE })

export const { themeFor, withThemePicked } = model

/**
 * The theme choice read back from what was kept, each part guarded on its own. What an older
 * Wren kept as `appearance` is read too: its Light and Dark become the one theme of that
 * scheme, and its System the default.
 */
export const themeChoiceOf = (saved: unknown): ThemeChoice => {
  const choice = model.themeChoiceOf(saved)
  const kept = isRecord(saved) ? saved : {}
  if (isThemeMode(kept.themeMode) || !isColorScheme(kept.appearance)) return choice
  return {
    ...choice,
    themeMode: THEME_MODES.single,
    theme: themeFor({
      choice: { ...DEFAULT_THEME_CHOICE, themeMode: THEME_MODES.system },
      tone: kept.appearance,
    }),
  }
}

// The scheme a device reports, dark when it says neither.
export const systemSchemeOf = (system: unknown): ColorScheme =>
  system === COLOR_SCHEMES.light ? COLOR_SCHEMES.light : COLOR_SCHEMES.dark
