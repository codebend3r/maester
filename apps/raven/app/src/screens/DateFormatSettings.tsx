import { DATE_FORMAT_LABELS, DATE_FORMAT_OPTIONS } from '@raven/core'

import { SettingsChoice, SettingsLine, SettingsSection } from '@/layouts'
import { useDateFormatSetting } from '@/queries/accountPreferences'
import { SETTINGS_COPY } from '@/screens/copy'

// The two ways to write a date, in raven's order, each called by its own example.
const FORMAT_OPTIONS = DATE_FORMAT_OPTIONS.map((format) => ({
  key: format,
  label: DATE_FORMAT_LABELS[format],
}))

/**
 * Dates, in Account: how the account writes its dates, "Oct 29, 1982" or "29 Oct 1982". The
 * choice is the account's, so it follows it to every app; Account shows this only while someone
 * is signed in, since nothing else can keep it.
 */
export const DateFormatSettings = () => {
  const { format, change, error } = useDateFormatSetting()
  return (
    <SettingsSection note={SETTINGS_COPY.dates.help} title={SETTINGS_COPY.dates.heading}>
      <SettingsChoice
        label={SETTINGS_COPY.dates.format}
        onChoose={change}
        options={FORMAT_OPTIONS}
        value={format}
      />
      {error !== null && <SettingsLine isAlert text={SETTINGS_COPY.dates.failed(error.message)} />}
    </SettingsSection>
  )
}
