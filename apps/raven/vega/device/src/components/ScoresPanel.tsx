import { RATING_PANEL_SHARED_COPY } from '@raven/ui/itemStatus'
import { StyleSheet, Text, View } from 'react-native'

import { PANEL_STYLES } from '@/components/panelStyles'
import type { ScoreCell } from '@/item/scoreCells'
import { COLOURS, FONT_SIZES, PANEL, RADII, SCORE_COLOURS, SPACE } from '@/theme/tokens'

type ScoreProps = { score: ScoreCell; isFirst: boolean }

// One score: its figure and scale, a bar filled to it in its source's colour, and the source's name.
const Score = ({ score, isFirst }: ScoreProps) => (
  <View
    style={[styles.cell, !isFirst && styles.divided]}
    accessible
    accessibilityLabel={score.said}
  >
    <View style={styles.score}>
      <Text style={styles.figure}>{score.figure}</Text>
      <Text style={styles.scale}>{score.scale}</Text>
    </View>
    <View style={styles.track}>
      <View
        style={[
          styles.fill,
          { width: `${score.fill}%`, backgroundColor: SCORE_COLOURS[score.source] },
        ]}
      />
    </View>
    <Text style={PANEL_STYLES.caption}>{score.label}</Text>
  </View>
)

type ScoresPanelProps = { scores: readonly ScoreCell[] }

// A title's review scores in one framed panel, only as wide as its scores; nothing with none.
export const ScoresPanel = ({ scores }: ScoresPanelProps) =>
  scores.length > 0 && (
    <View
      style={[PANEL_STYLES.frame, styles.panel]}
      accessibilityLabel={RATING_PANEL_SHARED_COPY.ratings}
    >
      {scores.map((score, index) => (
        <Score key={score.source} score={score} isFirst={index === 0} />
      ))}
    </View>
  )

const styles = StyleSheet.create({
  panel: { overflow: 'hidden' },
  cell: {
    height: PANEL.height,
    paddingHorizontal: SPACE.large,
    justifyContent: 'center',
    gap: SPACE.small,
  },
  divided: { borderLeftWidth: PANEL.frame, borderLeftColor: COLOURS.line },
  score: { flexDirection: 'row', alignItems: 'baseline', gap: SPACE.small / 2 },
  figure: { color: COLOURS.bark, fontSize: FONT_SIZES.figure, fontWeight: 'bold' },
  scale: { color: COLOURS.lichen, fontSize: FONT_SIZES.small },
  track: {
    height: PANEL.bar,
    borderRadius: RADII.pill,
    backgroundColor: COLOURS.track,
    overflow: 'hidden',
  },
  fill: { height: PANEL.bar, borderRadius: RADII.pill },
})
