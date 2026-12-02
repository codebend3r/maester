import { DATE_FORMAT_CHOICES, SETTINGS_COPY } from '@raven/wren'
import { useDateFormatSetting } from '@/lib/dateFormat'
import { NotedGroup } from '@/screens/Settings/NotedGroup'
import { SegmentedControl } from '@/ui/SegmentedControl/SegmentedControl'
import styles from '@/screens/Settings/DatesGroup.module.scss'

/**
 * How the account writes its dates, the month or the day first, each choice its own example. The
 * choice is the account's, so raven and every Wren signed in to it write dates the same way; a
 * server with accounts off has no account to keep it on, and no group.
 */
export function DatesGroup() {
  const { canChange, format, change } = useDateFormatSetting()
  return (
    canChange && (
      <NotedGroup heading={SETTINGS_COPY.dates} note={SETTINGS_COPY.datesNote}>
        <div className={styles.choice}>
          <SegmentedControl
            choices={DATE_FORMAT_CHOICES}
            label={SETTINGS_COPY.dateFormat}
            onSelect={change}
            selected={format}
          />
        </div>
      </NotedGroup>
    )
  )
}
