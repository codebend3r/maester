import { DATE_FORMAT_OPTIONS, THEME_MODES } from '@raven/core'
import { SETTING_CHOICES, SETTING_ROWS, SETTING_SCOPES } from '@raven/ui/headless'
import { choicesFrom } from '@/components/SettingRows/ChoiceRow'
import { RowProblem } from '@/components/SettingRows/RowNotes'
import { SegmentRow } from '@/components/SettingRows/SegmentRow'
import { SettingGroup } from '@/components/SettingRows/SettingGroup'
import { SwitchRow } from '@/components/SettingRows/SwitchRow'
import { type AccountKeeping, useAccountKeeping } from '@/lib/accountData'
import { useAccountPreferences } from '@/lib/accountPreferences'
import { ThemeGallery } from '@/pages/SettingsPage/ThemeGallery'
import { SETTINGS_COPY } from '@/pages/SettingsPage/copy'
import { useCardSize } from '@/stores/cardSize'
import { useServerReach } from '@/stores/serverReach'
import { useTheme } from '@/stores/theme'

const MODES = choicesFrom({
  values: Object.values(THEME_MODES),
  words: SETTING_CHOICES.themeMode,
})

const DATE_FORMATS = choicesFrom({
  values: DATE_FORMAT_OPTIONS,
  words: SETTING_CHOICES.dateFormat,
})

// Whether Raven follows the device from light to dark, and the theme it wears.
const ThemeGroup = () => {
  const mode = useTheme((state) => state.choice.themeMode)
  const setMode = useTheme((state) => state.setMode)
  return (
    <SettingGroup heading={SETTING_ROWS.theme.heading} scope={SETTING_SCOPES.device}>
      <SegmentRow
        label={SETTING_ROWS.theme.mode}
        hint={SETTING_ROWS.theme.modeHint}
        choices={MODES}
        value={mode}
        onChange={setMode}
      />
      <ThemeGallery />
    </SettingGroup>
  )
}

type DatesGroupProps = { keeping: AccountKeeping }

// How the account writes its dates, "Oct 29, 1982" or "29 Oct 1982", in every app.
const DatesGroup = ({ keeping }: DatesGroupProps) => {
  const { preferences, change, isBusy, error } = useAccountPreferences({ keeping })
  return (
    <SettingGroup heading={SETTING_ROWS.dates.heading} scope={SETTING_SCOPES.account}>
      <SegmentRow
        label={SETTING_ROWS.dates.format}
        choices={DATE_FORMATS}
        value={preferences.dateFormat}
        isDisabled={isBusy}
        onChange={(dateFormat) => change({ dateFormat })}
      />
      {error !== null && <RowProblem>{SETTINGS_COPY.saveFailed(error.message)}</RowProblem>}
    </SettingGroup>
  )
}

// Whether every library shares one card size.
const CardsGroup = () => {
  const isShared = useCardSize((state) => state.isShared)
  const setShared = useCardSize((state) => state.setShared)
  return (
    <SettingGroup heading={SETTING_ROWS.cards.heading} scope={SETTING_SCOPES.device}>
      <SwitchRow
        label={SETTING_ROWS.cards.shared}
        hint={SETTING_ROWS.cards.sharedHint}
        isOn={isShared}
        onChange={setShared}
      />
    </SettingGroup>
  )
}

// How Raven looks. Dates show only where an account can keep them: signed in, and in reach.
export const AppearanceSection = () => {
  const keeping = useAccountKeeping()
  const isOffline = useServerReach((state) => state.isOffline)
  return (
    <>
      <ThemeGroup />
      {keeping !== null && !isOffline && <DatesGroup keeping={keeping} />}
      <CardsGroup />
    </>
  )
}
