import { Pressable, StyleSheet, View } from 'react-native'

import type { CardsFrameProps } from '@/layouts/gridScaffold'
import { SEE_ALL } from '@/layouts/shelfKit'
import { Text, TEXT_VARIANTS } from '@/layouts/Text'
import { LINE_RATIO } from '@/layouts/textHeights'
import { OPACITIES, SIZES } from '@/theme/appTheme'
import { themedStyles } from '@/theme/useTheme'

type SectionHeadingProps = {
  title: string
  // What it says aloud: "See all: New and upcoming movies".
  label: string
  height: number
  onPress: () => void
}

// How far a long heading shrinks on a narrow phone before it is cut short.
const LEAST_TITLE_SCALE = 0.75

// The heading of a section with a page of its own: its name and See all, the whole row pressed to open the page.
export const SectionHeading = ({ title, label, height, onPress }: SectionHeadingProps) => {
  const styles = useStyles()
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="link"
      onPress={onPress}
      style={({ pressed }) => [styles.heading, { height }, pressed && styles.pressed]}
    >
      <Text
        variant={TEXT_VARIANTS.display}
        adjustsFontSizeToFit
        minimumFontScale={LEAST_TITLE_SCALE}
        numberOfLines={1}
        style={styles.title}
      >
        {title}
      </Text>
      <Text style={styles.seeAll}>{SEE_ALL}</Text>
    </Pressable>
  )
}

/**
 * A run of cards stands in a row of its own, the cards side by side. A section with a page of its
 * own wraps its first titles into rows like any other, so nothing under the thumb scrolls sideways.
 */
export const TouchCardsFrame = ({ gap, height, children }: CardsFrameProps) => (
  <View style={[frame.cards, { gap, height }]}>{children}</View>
)

const frame = StyleSheet.create({ cards: { flexDirection: 'row' } })

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    heading: { flexDirection: 'row', alignItems: 'center', gap: SIZES.space2 },
    pressed: { opacity: OPACITIES.pressed },
    title: {
      flex: 1,
      color: colours.text,
      fontSize: SIZES.textLg,
      lineHeight: SIZES.textLg * LINE_RATIO,
    },
    seeAll: { color: colours.muted, fontSize: SIZES.textSm, fontWeight: '600' },
  }),
)
