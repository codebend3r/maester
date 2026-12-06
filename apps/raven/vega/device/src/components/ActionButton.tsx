import { Pressable, StyleSheet, Text } from 'react-native'

import { COLOURS, FONT_SIZES, RADII, SPACE } from '@/theme/tokens'

type ActionButtonProps = {
  label: string
  onPress: () => void
  hasTVPreferredFocus?: boolean
}

// A button the remote lands on: moss at rest, Raven's red under focus.
export const ActionButton = ({
  label,
  onPress,
  hasTVPreferredFocus = false,
}: ActionButtonProps) => (
  <Pressable
    hasTVPreferredFocus={hasTVPreferredFocus}
    onPress={onPress}
    accessibilityRole="button"
    accessibilityLabel={label}
    style={({ focused }) => [styles.button, focused && styles.focused]}
  >
    <Text style={styles.label}>{label}</Text>
  </Pressable>
)

const styles = StyleSheet.create({
  button: {
    paddingVertical: SPACE.medium,
    paddingHorizontal: SPACE.large,
    borderRadius: RADII.card,
    backgroundColor: COLOURS.moss,
  },
  focused: { backgroundColor: COLOURS.leaf },
  label: { color: COLOURS.onLeaf, fontSize: FONT_SIZES.body },
})
