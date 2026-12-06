import { DEFAULT_THEME, THEME_TONES, type ThemeId, type ThemeTone, isThemeId } from '@raven/core'

// How Raven picks its theme: one for each of the device's schemes, or one whatever the device says.
export const THEME_MODES = { system: 'system', single: 'single' } as const

export type ThemeMode = (typeof THEME_MODES)[keyof typeof THEME_MODES]

const isThemeMode = (value: unknown): value is ThemeMode =>
  Object.values(THEME_MODES).some((mode) => mode === value)

// What the theme picker keeps: the mode, the one theme, and the theme for each scheme.
export type ThemeChoice = {
  mode: ThemeMode
  // The theme worn in the `single` mode.
  theme: ThemeId
  // The theme worn in the `system` mode while the device is light.
  lightTheme: ThemeId
  // The theme worn in the `system` mode while the device is dark.
  darkTheme: ThemeId
}

// The part of the choice that holds each scheme's theme.
const SLOT_KEYS = {
  [THEME_TONES.light]: 'lightTheme',
  [THEME_TONES.dark]: 'darkTheme',
} as const satisfies Record<ThemeTone, keyof ThemeChoice>

const DEFAULT_LIGHT_THEME = 'patina' satisfies ThemeId

/**
 * A first run: the one default theme, as Raven always wore. Matching the device is the
 * viewer's to turn on, and starts from Patina while it is light.
 */
export const DEFAULT_THEME_CHOICE: ThemeChoice = {
  mode: THEME_MODES.single,
  theme: DEFAULT_THEME,
  lightTheme: DEFAULT_LIGHT_THEME,
  darkTheme: DEFAULT_THEME,
}

// What was kept, each part as the storage holds it: a string, or null for none.
type KeptThemeChoice = { readonly [Part in keyof ThemeChoice]: string | null }

type ThemeOrProps = { kept: string | null; fallback: ThemeId }

const themeOr = ({ kept, fallback }: ThemeOrProps): ThemeId => (isThemeId(kept) ? kept : fallback)

// The theme choice read back from what was kept, each part guarded on its own.
export const themeChoiceOf = (kept: KeptThemeChoice): ThemeChoice => ({
  mode: isThemeMode(kept.mode) ? kept.mode : DEFAULT_THEME_CHOICE.mode,
  theme: themeOr({ kept: kept.theme, fallback: DEFAULT_THEME_CHOICE.theme }),
  lightTheme: themeOr({ kept: kept.lightTheme, fallback: DEFAULT_THEME_CHOICE.lightTheme }),
  darkTheme: themeOr({ kept: kept.darkTheme, fallback: DEFAULT_THEME_CHOICE.darkTheme }),
})

type ThemeForProps = {
  choice: ThemeChoice
  // The device's scheme now, or the slot of the two that the picker is setting.
  tone: ThemeTone
}

/**
 * The theme a choice keeps for a scheme: the one theme, or the scheme's own. Given the device's
 * scheme it is the theme Raven wears now; given a slot, the theme the picker shows as picked there.
 */
export const themeFor = ({ choice, tone }: ThemeForProps): ThemeId =>
  choice.mode === THEME_MODES.single ? choice.theme : choice[SLOT_KEYS[tone]]

type WithThemePickedProps = ThemeForProps & { theme: ThemeId }

// A choice with a theme picked: as the one theme, or as the scheme's own.
export const withThemePicked = ({ choice, tone, theme }: WithThemePickedProps): ThemeChoice =>
  choice.mode === THEME_MODES.single
    ? { ...choice, theme }
    : { ...choice, [SLOT_KEYS[tone]]: theme }
