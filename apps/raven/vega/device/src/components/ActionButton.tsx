import { Pressable, StyleSheet, Text, View } from 'react-native'

import { COLOURS, FONT_SIZES, RADII, SPACE, STREAMING } from '@/theme/tokens'

type ActionButtonProps = {
  label: string
  onPress: () => void
  hasTVPreferredFocus?: boolean
  // What it says aloud, where that is more than its words: "Show Pending".
  accessibilityLabel?: string
  // A page that is on: filled in Raven's red and said as selected, ringed in bark while the remote is on it.
  isOn?: boolean
  // Drawn faint, its press doing nothing; the remote still lands on it, so a screen keeps a place to start from.
  isDisabled?: boolean
  // A count in a round after its words, none at 0; `accessibilityLabel` says what it is of.
  count?: number
}

// A button the remote lands on: moss at rest, Raven's red under focus or while it is on.
export const ActionButton = ({
  label,
  onPress,
  hasTVPreferredFocus = false,
  accessibilityLabel = label,
  isOn = false,
  isDisabled = false,
  count = 0,
}: ActionButtonProps) => (
  <Pressable
    hasTVPreferredFocus={hasTVPreferredFocus}
    onPress={isDisabled ? undefined : onPress}
    accessibilityRole="button"
    accessibilityLabel={accessibilityLabel}
    accessibilityState={{ selected: isOn, disabled: isDisabled }}
    style={({ focused }) => [
      styles.button,
      isOn && styles.on,
      focused && styles.focused,
      focused && isOn && styles.focusedOn,
      isDisabled && styles.disabled,
    ]}
  >
    <Text style={styles.label}>{label}</Text>
    {count > 0 && (
      <View style={styles.count}>
        <Text style={styles.countLabel}>{count}</Text>
      </View>
    )}
  </Pressable>
)

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.medium,
    paddingVertical: SPACE.medium,
    paddingHorizontal: SPACE.large,
    borderRadius: RADII.card,
    borderWidth: 3,
    borderColor: 'transparent',
    backgroundColor: COLOURS.moss,
  },
  focused: { backgroundColor: COLOURS.leaf },
  on: { backgroundColor: COLOURS.leaf },
  // Focus on a page already on rings it, so the remote's place still shows.
  focusedOn: { borderColor: COLOURS.bark },
  disabled: { opacity: 0.5 },
  label: { color: COLOURS.onLeaf, fontSize: FONT_SIZES.body },
  // Ringed in the button's ink, so it still stands out on a button filled in Raven's red.
  count: {
    minWidth: STREAMING.count,
    height: STREAMING.count,
    paddingHorizontal: SPACE.small,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADII.pill,
    borderWidth: STREAMING.edge,
    borderColor: COLOURS.onLeaf,
    backgroundColor: COLOURS.leaf,
  },
  countLabel: { color: COLOURS.onLeaf, fontSize: FONT_SIZES.small, fontWeight: 'bold' },
})
