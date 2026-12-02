import { DATE_FORMAT_CHOICES, SETTINGS_COPY } from '@raven/wren'
import { useDateFormatSetting } from '@raven/wren-native'
import { View } from 'react-native'

import { NotedGroup } from '@/screens/settings/NotedGroup'
import { themedStyles } from '@/theme/wrenTheme'
import { SPACE } from '@/theme/wrenTokens'
import { GroupedList } from '@/ui/GroupedList'
import { SegmentedControl } from '@/ui/SegmentedControl'

const useStyles = themedStyles(() => ({
  choice: { paddingVertical: SPACE.s4 },
}))

/**
 * How the account writes its dates, the month or the day first, each choice its own example. The
 * choice is the account's, so raven and every Wren signed in to it write dates the same way; a
 * build that opens with no sign-in has no account to keep it on, and no group.
 */
export function DatesGroup() {
  const styles = useStyles()
  const { canChange, format, change } = useDateFormatSetting()
  return (
    canChange && (
      <NotedGroup note={SETTINGS_COPY.datesNote}>
        <GroupedList heading={SETTINGS_COPY.dates}>
          <View style={styles.choice}>
            <SegmentedControl
              choices={DATE_FORMAT_CHOICES}
              label={SETTINGS_COPY.dateFormat}
              onSelect={change}
              selected={format}
            />
          </View>
        </GroupedList>
      </NotedGroup>
    )
  )
}
