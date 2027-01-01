import { SETTING_SCOPE_NAMES, type SettingScope } from '@raven/ui/settings'
import type { ReactNode } from 'react'
import { StyleSheet, Text, View } from 'react-native'

import { COLOURS, RADII, SETTINGS, SPACE } from '@/theme/tokens'

type SettingsGroupProps = {
  heading: string
  // Who the group changes things for, said beside its heading; null where it changes nothing.
  scope: SettingScope | null
  // One sentence under the card.
  note?: string | null
  children: ReactNode
}

// A group of settings: its heading and who it is for, its rows in one card ruled by hairlines, and its note.
export const SettingsGroup = ({ heading, scope, note = null, children }: SettingsGroupProps) => (
  <View style={styles.group}>
    <View style={styles.head}>
      <Text accessibilityRole="header" style={styles.heading}>
        {heading}
      </Text>
      {scope !== null && <Text style={styles.scope}>{SETTING_SCOPE_NAMES[scope]}</Text>}
    </View>
    <View style={styles.card}>{children}</View>
    {note !== null && <Text style={styles.note}>{note}</Text>}
  </View>
)

const styles = StyleSheet.create({
  group: { gap: SPACE.medium },
  head: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingHorizontal: SETTINGS.group.inset,
  },
  heading: { color: COLOURS.bark, fontSize: SETTINGS.group.heading, fontWeight: '600' },
  scope: { color: COLOURS.lichen, fontSize: SETTINGS.group.scope },
  // The card shows through the gap between its rows, which is what rules them.
  card: {
    gap: 1,
    borderRadius: RADII.panel,
    backgroundColor: COLOURS.hairline,
    overflow: 'hidden',
  },
  note: {
    paddingHorizontal: SETTINGS.group.inset,
    color: COLOURS.lichen,
    fontSize: SETTINGS.row.hint,
  },
})
