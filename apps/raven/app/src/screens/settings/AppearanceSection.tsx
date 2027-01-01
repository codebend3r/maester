import {
  DATE_FORMAT_OPTIONS,
  THEME_MODES,
  THEME_TONES,
  type ThemeMode,
  type ThemeTone,
} from '@raven/core'
import { SETTING_CHOICES, SETTING_ROWS, SETTING_SCOPES } from '@raven/ui/headless'

import { useAccountSession } from '@/account/session'
import { SettingsChoice, SettingsGroup, SettingsNotice } from '@/layouts'
import { useDateFormatSetting } from '@/queries/accountPreferences'
import { SETTINGS_COPY } from '@/screens/settings/copy'
import { optionsFrom } from '@/screens/settings/options'
import { useAppPrefs, useThemeChoice } from '@/stores/appPrefs'
import { appThemeOf } from '@/theme/appTheme'
import { themePickOf } from '@/theme/useTheme'

const ROWS = SETTING_ROWS.theme

const MODE_OPTIONS = optionsFrom({
  values: [THEME_MODES.system, THEME_MODES.single],
  words: SETTING_CHOICES.themeMode,
})

const FORMAT_OPTIONS = optionsFrom({
  values: DATE_FORMAT_OPTIONS,
  words: SETTING_CHOICES.dateFormat,
})

type ThemeRow = { label: string; tone: ThemeTone }

// The themes each mode picks: the one worn whatever the device says, or one for light and one for dark.
const THEME_ROWS = {
  [THEME_MODES.single]: [{ label: ROWS.one, tone: THEME_TONES.dark }],
  [THEME_MODES.system]: [
    { label: ROWS.light, tone: THEME_TONES.light },
    { label: ROWS.dark, tone: THEME_TONES.dark },
  ],
} as const satisfies Record<ThemeMode, readonly ThemeRow[]>

/**
 * Which theme Raven wears on this device: one, or one for while the device is light and another
 * for while it is dark. Each theme is shown by its own colour.
 */
const ThemeGroup = () => {
  const choice = useThemeChoice()
  const change = useAppPrefs((state) => state.change)
  return (
    <SettingsGroup heading={ROWS.heading} scope={SETTING_SCOPES.device}>
      <SettingsChoice
        hint={ROWS.modeHint}
        label={ROWS.mode}
        onChoose={(themeMode) => change({ themeMode })}
        options={MODE_OPTIONS}
        value={choice.themeMode}
      />
      {THEME_ROWS[choice.themeMode].map(({ label, tone }) => {
        const { options, value, onChoose } = themePickOf({ choice, tone, change })
        return (
          <SettingsChoice
            key={tone}
            label={label}
            onChoose={onChoose}
            options={options.map((option) => ({
              ...option,
              hint: null,
              dot: appThemeOf(option.key).palette.accent,
            }))}
            value={value}
          />
        )
      })}
    </SettingsGroup>
  )
}

// How the account writes its dates, which follows it to every app.
const DatesGroup = () => {
  const { format, change, error } = useDateFormatSetting()
  return (
    <SettingsGroup heading={SETTING_ROWS.dates.heading} scope={SETTING_SCOPES.account}>
      <SettingsChoice
        label={SETTING_ROWS.dates.format}
        onChoose={change}
        options={FORMAT_OPTIONS}
        value={format}
      />
      {error !== null && <SettingsNotice isAlert text={SETTINGS_COPY.saveFailed(error.message)} />}
    </SettingsGroup>
  )
}

// How Raven looks: this device's theme, and while someone is signed in their way of writing dates.
export const AppearanceSection = () => {
  const isSignedIn = useAccountSession((state) => state.session !== null)
  return (
    <>
      <ThemeGroup />
      {isSignedIn && <DatesGroup />}
    </>
  )
}

export const AppearanceValue = () => SETTING_CHOICES.themeMode[useThemeChoice().themeMode].label
