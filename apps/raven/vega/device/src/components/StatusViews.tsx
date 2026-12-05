import { Pressable, StyleSheet, Text, View } from 'react-native'

import { VEGA_COPY } from '@/copy'
import { COLOURS, FONT_SIZES, RADII, SPACE } from '@/theme/tokens'

type MessageProps = { message: string }

// A screen that only says one thing: loading, empty, or why there is nothing.
export const Message = ({ message }: MessageProps) => (
  <View style={styles.centre}>
    <Text style={styles.message}>{message}</Text>
  </View>
)

export const Loading = () => <Message message={VEGA_COPY.loading} />

type FailedProps = { onRetry: () => void }

// The server did not answer: say so, with the one thing to do about it.
export const Failed = ({ onRetry }: FailedProps) => (
  <View style={styles.centre}>
    <Text style={styles.message}>{VEGA_COPY.failed}</Text>
    <Pressable
      hasTVPreferredFocus
      onPress={onRetry}
      accessibilityRole="button"
      style={({ focused }) => [styles.button, focused && styles.focused]}
    >
      <Text style={styles.buttonLabel}>{VEGA_COPY.retry}</Text>
    </Pressable>
  </View>
)

const styles = StyleSheet.create({
  centre: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACE.large,
    padding: SPACE.edge,
  },
  message: { color: COLOURS.bark, fontSize: FONT_SIZES.title, textAlign: 'center' },
  button: {
    paddingVertical: SPACE.medium,
    paddingHorizontal: SPACE.large,
    borderRadius: RADII.card,
    backgroundColor: COLOURS.moss,
  },
  focused: { backgroundColor: COLOURS.leaf },
  buttonLabel: { color: COLOURS.onLeaf, fontSize: FONT_SIZES.body },
})
