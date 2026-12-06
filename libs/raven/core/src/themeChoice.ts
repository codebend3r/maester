import { isRecord, oneOf } from '@/schema'
import { DEFAULT_THEME, THEME_TONES, type ThemeId, type ThemeTone, isThemeId } from '@/themes'

// How an app picks its theme: one for each of the device's schemes, or one whatever the device says.
export const THEME_MODES = { system: 'system', single: 'single' } as const

export type ThemeMode = (typeof THEME_MODES)[keyof typeof THEME_MODES]

export const isThemeMode = oneOf(Object.values(THEME_MODES))

// What every theme picker keeps, over an app's own theme ids: the mode, the one theme, and the theme for each scheme.
export type ThemeChoiceOver<Id extends string> = {
  themeMode: ThemeMode
  // The theme worn in the `single` mode.
  theme: Id
  // The theme worn in the `system` mode while the device is light.
  lightTheme: Id
  // The theme worn in the `system` mode while the device is dark.
  darkTheme: Id
}

// The part of the choice that holds each scheme's theme.
const SLOT_KEYS = {
  [THEME_TONES.light]: 'lightTheme',
  [THEME_TONES.dark]: 'darkTheme',
} as const satisfies Record<ThemeTone, keyof ThemeChoiceOver<string>>

// The parts of a choice a pick can change: the one theme, or a scheme's own.
export type PickedThemes<Id extends string> = Partial<
  Pick<ThemeChoiceOver<Id>, 'theme' | (typeof SLOT_KEYS)[ThemeTone]>
>

type ModeOf = Pick<ThemeChoiceOver<string>, 'themeMode'>

// Whether a choice matches the device, wearing a theme for each of its schemes.
export const isMatchingDevice = (choice: ModeOf): boolean => choice.themeMode === THEME_MODES.system

// The choice alone, out of a store that keeps it among other preferences.
export const themeChoiceIn = <Id extends string>({
  themeMode,
  theme,
  lightTheme,
  darkTheme,
}: ThemeChoiceOver<Id>): ThemeChoiceOver<Id> => ({ themeMode, theme, lightTheme, darkTheme })

// What a theme picker is called: the one theme, or each scheme's own while matching the device.
export type ThemeLabels = {
  theme: string
  themeFor: Readonly<Record<ThemeTone, string>>
}

type ThemeLabelOfProps = {
  choice: ModeOf
  // The slot of the two that the picker is setting, or the device's scheme now.
  tone: ThemeTone
  labels: ThemeLabels
}

// What a theme picker is called: the slot's theme while matching the device, else the one theme.
export const themeLabelOf = ({ choice, tone, labels }: ThemeLabelOfProps): string =>
  isMatchingDevice(choice) ? labels.themeFor[tone] : labels.theme

type ThemeForProps<Id extends string> = {
  choice: ThemeChoiceOver<Id>
  // The device's scheme now, or the slot of the two that the picker is setting.
  tone: ThemeTone
}

type WithThemePickedProps<Id extends string> = ThemeForProps<Id> & { theme: Id }

// An app's theme choice, read back, worn and picked over its own theme ids.
type ThemeChoiceModel<Id extends string> = {
  // The theme choice read back from what was kept, each part guarded on its own.
  themeChoiceOf: (saved: unknown) => ThemeChoiceOver<Id>
  /**
   * The theme a choice keeps for a scheme: the one theme, or the scheme's own. Given the device's
   * scheme it is the theme worn now; given a slot, the theme the picker shows as picked there.
   */
  themeFor: (props: ThemeForProps<Id>) => Id
  // What picking a theme changes: the one theme, or the scheme's own while matching the device.
  withThemePicked: (props: WithThemePickedProps<Id>) => PickedThemes<Id>
}

type ThemeChoiceModelProps<Id extends string> = {
  isId: (value: unknown) => value is Id
  // A first run's choice, and what each part falls back to when what was kept is no theme.
  defaults: ThemeChoiceOver<Id>
}

// The theme choice over an app's theme ids, so Raven's and Wren's keep the same rules.
export const themeChoiceModel = <Id extends string>({
  isId,
  defaults,
}: ThemeChoiceModelProps<Id>): ThemeChoiceModel<Id> => {
  type ThemeOrProps = { kept: unknown; fallback: Id }
  const themeOr = ({ kept, fallback }: ThemeOrProps): Id => (isId(kept) ? kept : fallback)
  return {
    themeChoiceOf: (saved) => {
      const kept = isRecord(saved) ? saved : {}
      return {
        themeMode: isThemeMode(kept.themeMode) ? kept.themeMode : defaults.themeMode,
        theme: themeOr({ kept: kept.theme, fallback: defaults.theme }),
        lightTheme: themeOr({ kept: kept.lightTheme, fallback: defaults.lightTheme }),
        darkTheme: themeOr({ kept: kept.darkTheme, fallback: defaults.darkTheme }),
      }
    },
    themeFor: ({ choice, tone }) =>
      isMatchingDevice(choice) ? choice[SLOT_KEYS[tone]] : choice.theme,
    withThemePicked: ({ choice, tone, theme }) =>
      isMatchingDevice(choice) ? { [SLOT_KEYS[tone]]: theme } : { theme },
  }
}

// What every Raven theme picker keeps: the mode, the one theme, and the theme for each scheme.
export type ThemeChoice = ThemeChoiceOver<ThemeId>

const DEFAULT_LIGHT_THEME = 'patina' satisfies ThemeId

/**
 * A first run: the one default theme, as Raven always wore. Matching the device is the
 * viewer's to turn on, and starts from Patina while it is light and Verdigris while it is dark.
 */
export const DEFAULT_THEME_CHOICE: ThemeChoice = {
  themeMode: THEME_MODES.single,
  theme: DEFAULT_THEME,
  lightTheme: DEFAULT_LIGHT_THEME,
  darkTheme: DEFAULT_THEME,
}

export const { themeChoiceOf, themeFor, withThemePicked } = themeChoiceModel({
  isId: isThemeId,
  defaults: DEFAULT_THEME_CHOICE,
})
