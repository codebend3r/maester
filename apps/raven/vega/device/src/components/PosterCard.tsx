import { useState } from 'react'
import { Image, Pressable, StyleSheet, Text, View } from 'react-native'

import { COLOURS, FONT_SIZES, POSTER, RADII, SPACE } from '@/theme/tokens'

type PosterCardProps = {
  title: string
  // The poster's address; null draws the title on moss instead.
  poster: string | null
  onPress: () => void
  hasTVPreferredFocus?: boolean
}

/**
 * One title on a shelf: its poster, outlined in Raven's red while the remote is on it. A poster
 * that fails to load gives way to the title, as a title with none shows.
 */
export const PosterCard = ({
  title,
  poster,
  onPress,
  hasTVPreferredFocus = false,
}: PosterCardProps) => {
  const [hasFailed, setHasFailed] = useState(false)
  const picture = hasFailed ? null : poster
  return (
    <Pressable
      hasTVPreferredFocus={hasTVPreferredFocus}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
      style={({ focused }) => [styles.card, focused && styles.focused]}
    >
      {picture !== null && (
        <Image source={{ uri: picture }} style={styles.poster} onError={() => setHasFailed(true)} />
      )}
      {picture === null && (
        <View style={styles.blank}>
          <Text style={styles.title}>{title}</Text>
        </View>
      )}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  card: {
    width: POSTER.width,
    height: POSTER.height,
    borderRadius: RADII.card,
    borderWidth: 4,
    borderColor: COLOURS.night,
    overflow: 'hidden',
  },
  focused: { borderColor: COLOURS.leaf, transform: [{ scale: 1.05 }] },
  poster: { width: '100%', height: '100%' },
  blank: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACE.medium,
    backgroundColor: COLOURS.moss,
  },
  title: { color: COLOURS.bark, fontSize: FONT_SIZES.body, textAlign: 'center' },
})
