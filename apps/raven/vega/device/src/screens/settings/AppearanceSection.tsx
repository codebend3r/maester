import { DATE_FORMAT_OPTIONS } from '@raven/core'
import { SETTING_CHOICES, SETTING_ROWS, SETTING_SCOPES } from '@raven/ui/settings'

import { useAccountDateFormatSetting } from '@/account/accountData'
import { ChoiceRow, FailureRow } from '@/components/settings/rows'
import { SettingsGroup } from '@/components/settings/SettingsGroup'
import { refusalOf } from '@/settings/failure'

const { dates: DATES } = SETTING_ROWS

// How dates are written, which the account keeps for every app. The theme is not offered: this app has one.
export const AppearanceSection = () => {
  const { canChange, format, change, error } = useAccountDateFormatSetting()
  return (
    <SettingsGroup heading={DATES.heading} scope={SETTING_SCOPES.account}>
      <ChoiceRow
        choices={SETTING_CHOICES.dateFormat}
        isDisabled={!canChange}
        label={DATES.format}
        onChoose={change}
        value={format}
        values={DATE_FORMAT_OPTIONS}
      />
      <FailureRow text={refusalOf({ error })} />
    </SettingsGroup>
  )
}
