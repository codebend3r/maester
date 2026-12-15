import { DATE_FORMATS, DATE_FORMAT_LABELS, DATE_FORMAT_OPTIONS, type DateFormat } from '@raven/core'
import { type AccountKeeping, useAccountKeeping } from '@/lib/accountData'
import { useAccountPreferences } from '@/lib/accountPreferences'
import { Section } from '@/pages/SettingsPage/Section'
import { type Choices, Setting } from '@/pages/SettingsPage/Setting'
import { SETTINGS_COPY } from '@/pages/SettingsPage/copy'
import styles from '@/pages/SettingsPage/SettingsPage.module.scss'
import { Alert, ALERT_TONES } from '@/components/Alert/Alert'

const COPY = SETTINGS_COPY.dates

// Each format is called by its own example.
const CHOICES = {
  [DATE_FORMATS.monthFirst]: {
    label: DATE_FORMAT_LABELS[DATE_FORMATS.monthFirst],
    hint: COPY.hints[DATE_FORMATS.monthFirst],
  },
  [DATE_FORMATS.dayFirst]: {
    label: DATE_FORMAT_LABELS[DATE_FORMATS.dayFirst],
    hint: COPY.hints[DATE_FORMATS.dayFirst],
  },
} as const satisfies Choices<DateFormat>

type DateFormatChoiceProps = { keeping: AccountKeeping }

const DateFormatChoice = ({ keeping }: DateFormatChoiceProps) => {
  const { preferences, change, isBusy, error } = useAccountPreferences({ keeping })
  return (
    <Section icon="calendar" title={COPY.heading} help={COPY.help}>
      {/* The section names it already, so the fieldset is no group of its own to a screen reader. */}
      <fieldset role="none" className={styles.settings} disabled={isBusy}>
        <Setting
          label={COPY.format}
          icon="calendar"
          values={DATE_FORMAT_OPTIONS}
          choices={CHOICES}
          value={preferences.dateFormat}
          onChange={(dateFormat) => change({ dateFormat })}
        />
      </fieldset>
      {error !== null && <Alert tone={ALERT_TONES.error}>{COPY.failed(error.message)}</Alert>}
    </Section>
  )
}

/**
 * How the account writes its dates, "Oct 29, 1982" or "29 Oct 1982": the account's choice, so
 * it follows it to every app. Nothing shows where nothing can keep it: accounts off, or no one
 * signed in.
 */
export const DateFormatSection = () => {
  const keeping = useAccountKeeping()
  return keeping !== null && <DateFormatChoice keeping={keeping} />
}
