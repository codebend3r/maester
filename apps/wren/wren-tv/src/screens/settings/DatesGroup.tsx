import { DATE_FORMAT_CHOICES, SETTINGS_COPY } from '@raven/wren'
import { useDateFormatSetting } from '@raven/wren-native'

import { SettingsGroup, SettingsInset } from '@/screens/settings/parts'
import { ChoiceRow } from '@/ui/ChoiceRow'

/**
 * How the account writes its dates, the month or the day first, each choice its own example. The
 * choice is the account's, so raven and every Wren signed in to it write dates the same way; a
 * build that opens with no sign-in has no account to keep it on, and no group.
 */
export function DatesGroup() {
  const { canChange, format, change } = useDateFormatSetting()
  return (
    canChange && (
      <SettingsGroup heading={SETTINGS_COPY.dates} note={SETTINGS_COPY.datesNote}>
        <SettingsInset>
          <ChoiceRow
            choices={DATE_FORMAT_CHOICES}
            label={SETTINGS_COPY.dateFormat}
            onSelect={change}
            selected={format}
          />
        </SettingsInset>
      </SettingsGroup>
    )
  )
}
