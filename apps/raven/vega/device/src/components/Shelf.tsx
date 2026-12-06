import type { ReactNode } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'

import { COLOURS, FONT_SIZES, SPACE } from '@/theme/tokens'

type ShelfProps = {
  // The shelf's name over its cards; null for a page that is one run, which has none.
  title: string | null
  children: ReactNode
}

// A row of cards under its name, if it has one, scrolled sideways by the remote.
export const Shelf = ({ title, children }: ShelfProps) => (
  <View style={styles.shelf}>
    {title !== null && <Text style={styles.title}>{title}</Text>}
    <ScrollView horizontal contentContainerStyle={styles.cards}>
      {children}
    </ScrollView>
  </View>
)

const styles = StyleSheet.create({
  shelf: { gap: SPACE.medium },
  title: { color: COLOURS.bark, fontSize: FONT_SIZES.title, paddingHorizontal: SPACE.edge },
  cards: { gap: SPACE.medium, paddingHorizontal: SPACE.edge, paddingVertical: SPACE.small },
})
