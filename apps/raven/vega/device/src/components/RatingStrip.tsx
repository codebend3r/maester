import type { Rating } from '@raven/core'
import { RATING_PANEL_SHARED_COPY } from '@raven/ui/itemStatus'
import { StyleSheet, Text, View } from 'react-native'

import { stripScoresOf } from '@/item/scoreCells'
import { COLOURS, PANEL, RADII, REQUEST_CARD, SCORE_COLOURS } from '@/theme/tokens'

const { strip: STRIP } = REQUEST_CARD

// How many scores a card's width holds, so a source is as wide on every card.
const PER_CARD = 4

type RatingStripProps = {
  ratings: readonly Rating[]
  // The width of the card it stands on.
  width: number
}

/**
 * Every score a title has, small enough for its card, as the web's strip: each its number over a
 * thin bar in its source's colour and the source's short name, a quarter of the card wide. A
 * title with none draws nothing, and the remote never lands on one.
 */
export const RatingStrip = ({ ratings, width }: RatingStripProps) => {
  const scores = stripScoresOf(ratings)
  const cell = { width: (width - 2 * PANEL.frame) / PER_CARD }
  return (
    scores.length > 0 && (
      <View style={styles.strip} accessibilityLabel={RATING_PANEL_SHARED_COPY.ratings}>
        {scores.map((score, index) => (
          <View
            key={score.source}
            style={[styles.cell, cell, index > 0 && styles.divided]}
            accessible
            focusable={false}
            accessibilityLabel={score.said}
          >
            <Text numberOfLines={1} style={styles.figure}>
              {score.figure}
            </Text>
            <View style={styles.track}>
              <View
                style={[
                  styles.fill,
                  { width: `${score.fill}%`, backgroundColor: SCORE_COLOURS[score.source] },
                ]}
              />
            </View>
            <Text numberOfLines={1} style={styles.name}>
              {score.name}
            </Text>
          </View>
        ))}
      </View>
    )
  )
}

const styles = StyleSheet.create({
  strip: {
    flexDirection: 'row',
    alignSelf: 'flex-start',
    borderRadius: STRIP.radius,
    borderWidth: PANEL.frame,
    borderColor: COLOURS.line,
    overflow: 'hidden',
  },
  cell: { gap: STRIP.gap, padding: STRIP.padding },
  divided: { borderLeftWidth: PANEL.frame, borderLeftColor: COLOURS.line },
  figure: { ...STRIP.figure, color: COLOURS.bark, fontWeight: 'bold' },
  track: {
    height: STRIP.bar,
    borderRadius: RADII.pill,
    backgroundColor: COLOURS.track,
    overflow: 'hidden',
  },
  fill: { height: STRIP.bar, borderRadius: RADII.pill },
  name: { ...STRIP.source, color: COLOURS.birch, fontWeight: '600' },
})
