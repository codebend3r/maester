import { REQUESTS_COPY } from '@raven/core'
import { useState } from 'react'
import { Image, Pressable, StyleSheet, Text, View } from 'react-native'

import { CHECK, COLOURS, FONT_SIZES, POSTER, RADII, SPACE } from '@/theme/tokens'

// The tick in a requested title's check, and what it says with the title's name.
const REQUESTED_MARK = { tick: '✓', said: REQUESTS_COPY.request.requested } as const

type PosterCardProps = {
  title: string
  // The poster's address; null draws the title on moss instead.
  poster: string | null
  onPress: () => void
  hasTVPreferredFocus?: boolean
  // Requested, or held by its downloader already: a green check in the poster's corner, as every Raven draws it.
  isRequested?: boolean
}

/**
 * One title on a shelf: its poster, outlined in Raven's red while the remote is on it. A poster
 * that fails to load gives way to the title, as a title with none shows. A requested title wears
 * a green check in its bottom right corner.
 */
export const PosterCard = ({
  title,
  poster,
  onPress,
  hasTVPreferredFocus = false,
  isRequested = false,
}: PosterCardProps) => {
  const [hasFailed, setHasFailed] = useState(false)
  const picture = hasFailed ? null : poster
  return (
    <Pressable
      hasTVPreferredFocus={hasTVPreferredFocus}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={isRequested ? `${title}, ${REQUESTED_MARK.said}` : title}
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
      {isRequested && (
        <View pointerEvents="none" style={styles.check}>
          <Text style={styles.tick}>{REQUESTED_MARK.tick}</Text>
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
  check: {
    position: 'absolute',
    right: CHECK.inset,
    bottom: CHECK.inset,
    width: CHECK.size,
    height: CHECK.size,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLOURS.requested,
  },
  tick: { color: COLOURS.onPicture, fontSize: FONT_SIZES.body, fontWeight: 'bold' },
})
