import type { ReactNode, Ref } from 'react'
import { type AccessibilityRole, Pressable, StyleSheet, Text, View } from 'react-native'

import { COLOURS, RADII, SETTINGS, SPACE } from '@/theme/tokens'

// What a row says: its name, and at most one short sentence under it.
export type SettingWords = { label: string; hint?: string | null }

type SettingRowProps = SettingWords & {
  // What it says aloud: its name and where it stands.
  said: string
  // What an adjustable row stands at, said after its name and again as it changes; the others say theirs in `said`.
  saidValue?: string
  accessibilityRole: AccessibilityRole
  // Whether a switch is on; left out for anything else.
  isOn?: boolean
  // What Select does; left out for a row that is only read.
  onPress?: () => void
  onBlur?: () => void
  // Drawn faint, its press doing nothing.
  isDisabled?: boolean
  // The row itself, for a sheet it opens to hand the remote back to.
  rowRef?: Ref<View>
  // Its control or its value, at the right.
  children?: ReactNode
}

/**
 * One row of a settings card. The remote lands on every one, a row only read included, since
 * Vega scrolls a page only as far as the remote goes: ringed in bark while it is there.
 */
export const SettingRow = ({
  label,
  hint = null,
  said,
  saidValue,
  accessibilityRole,
  isOn,
  onPress,
  onBlur,
  isDisabled = false,
  rowRef,
  children,
}: SettingRowProps) => (
  <Pressable
    ref={rowRef}
    accessibilityHint={hint ?? undefined}
    accessibilityLabel={said}
    accessibilityRole={accessibilityRole}
    accessibilityState={{ checked: isOn, disabled: isDisabled }}
    accessibilityValue={saidValue === undefined ? undefined : { text: saidValue }}
    onBlur={onBlur}
    onPress={isDisabled ? undefined : onPress}
    style={({ focused }) => [styles.row, focused && styles.focused]}
  >
    <View style={[styles.words, isDisabled && styles.disabled]}>
      <Text style={styles.label}>{label}</Text>
      {hint !== null && <Text style={styles.hint}>{hint}</Text>}
    </View>
    <View style={[styles.control, isDisabled && styles.disabled]}>{children}</View>
  </Pressable>
)

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.large,
    minHeight: SETTINGS.row.height,
    paddingVertical: SPACE.medium,
    paddingHorizontal: SETTINGS.row.across,
    borderWidth: SETTINGS.ring,
    borderColor: 'transparent',
    backgroundColor: COLOURS.canopy,
  },
  focused: {
    borderRadius: RADII.panel,
    borderColor: COLOURS.bark,
    backgroundColor: COLOURS.mossHi,
  },
  disabled: { opacity: 0.5 },
  words: { flex: 1, gap: SPACE.small },
  label: { color: COLOURS.bark, fontSize: SETTINGS.row.label },
  hint: { color: COLOURS.lichen, fontSize: SETTINGS.row.hint },
  control: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: SPACE.medium },
})
