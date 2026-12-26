import { STREAMING_COPY } from '@raven/core'
import { Pressable, StyleSheet, Text, View } from 'react-native'

import { useNavigation } from '@/navigation/navigation'
import { STREAMS_SCREEN } from '@/navigation/screens'
import { COLOURS, FONT_SIZES, RADII, SPACE, STREAMING } from '@/theme/tokens'

type StreamingPillProps = { people: number }

// How many people are streaming, in the corner of Home as every Raven shows its owner; it opens Streams.
export const StreamingPill = ({ people }: StreamingPillProps) => {
  const open = useNavigation((state) => state.open)
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={STREAMING_COPY.openStreams(people)}
      onPress={() => open(STREAMS_SCREEN)}
      style={({ focused }) => [styles.pill, focused && styles.focused]}
    >
      <View style={styles.dot} />
      <Text style={styles.words}>{STREAMING_COPY.streaming(people)}</Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.medium,
    height: STREAMING.pill,
    paddingHorizontal: SPACE.large,
    borderRadius: RADII.pill,
    borderWidth: STREAMING.edge,
    borderColor: COLOURS.fernEdge,
    backgroundColor: COLOURS.fernWash,
  },
  focused: { borderColor: COLOURS.bark },
  dot: {
    width: STREAMING.dot,
    height: STREAMING.dot,
    borderRadius: RADII.pill,
    backgroundColor: COLOURS.fern,
  },
  words: { color: COLOURS.bark, fontSize: FONT_SIZES.body, fontWeight: '600' },
})
