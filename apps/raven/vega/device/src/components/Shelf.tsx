import type { ReactNode } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'

import { COLOURS, FONT_SIZES, RADII, SPACE } from '@/theme/tokens'

// A heading that opens the shelf's own page: the words beside its name, and what it says aloud.
export type ShelfLink = { words: string; said: string; onPress: () => void }

type ShelfHeadingProps = { title: string; link: ShelfLink | null }

/**
 * A shelf's name, which the remote lands on where it opens a page: a moss plate and a ring round
 * the name and its words. The press takes the shelf's whole width, so Up from any card meets it.
 */
const ShelfHeading = ({ title, link }: ShelfHeadingProps) => (
  <>
    {link === null && <Text style={[styles.title, styles.heading]}>{title}</Text>}
    {link !== null && (
      <Pressable
        onPress={link.onPress}
        accessibilityRole="button"
        accessibilityLabel={link.said}
        style={styles.link}
      >
        {({ focused }) => (
          <View style={[styles.plate, focused && styles.plateFocused]}>
            <Text style={styles.title}>{title}</Text>
            <Text style={[styles.words, focused && styles.wordsFocused]}>{link.words}</Text>
          </View>
        )}
      </Pressable>
    )}
  </>
)

type ShelfProps = {
  // The shelf's name over its cards; null for a page that is one run, which has none.
  title: string | null
  // Where its name leads; null for a shelf with no page of its own.
  link?: ShelfLink | null
  children: ReactNode
}

// A row of cards under its name, if it has one, scrolled sideways by the remote.
export const Shelf = ({ title, link = null, children }: ShelfProps) => (
  <View style={styles.shelf}>
    {title !== null && <ShelfHeading title={title} link={link} />}
    <ScrollView horizontal contentContainerStyle={styles.cards}>
      {children}
    </ScrollView>
  </View>
)

const styles = StyleSheet.create({
  shelf: { gap: SPACE.medium },
  title: { color: COLOURS.bark, fontSize: FONT_SIZES.title },
  heading: { paddingHorizontal: SPACE.edge },
  // The plate's own padding and edge stand outside the page's, so the name lines up with the cards.
  link: { paddingHorizontal: SPACE.edge - SPACE.medium, alignItems: 'flex-start' },
  plate: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.medium,
    paddingVertical: SPACE.small,
    paddingHorizontal: SPACE.medium,
    borderRadius: RADII.card,
    borderWidth: 3,
    borderColor: 'transparent',
  },
  plateFocused: { borderColor: COLOURS.leaf, backgroundColor: COLOURS.moss },
  words: { color: COLOURS.lichen, fontSize: FONT_SIZES.body },
  wordsFocused: { color: COLOURS.bark },
  cards: { gap: SPACE.medium, paddingHorizontal: SPACE.edge, paddingVertical: SPACE.small },
})
