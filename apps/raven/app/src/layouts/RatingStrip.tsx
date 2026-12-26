import { type Rating, inSourceOrder, scoreBarPercent, scoreFigure } from '@raven/core'
import { RATING_PANEL_SHARED_COPY } from '@raven/ui/headless'
import { useMemo } from 'react'
import { StyleSheet, View, useWindowDimensions } from 'react-native'

import type { StripScale } from '@/layouts/captionScales'
import { PANEL_BORDER_WIDTH, panelFrameOf } from '@/layouts/RatingPanel'
import { Text, TEXT_VARIANTS } from '@/layouts/Text'
import { LINE_RATIO, linesHeightOf } from '@/layouts/textHeights'
import { type Palette, RATING_COLOURS } from '@/theme/appTheme'
import { useTheme } from '@/theme/useTheme'

// How many scores share a line: all four, or two on a card too narrow to read four across.
const PER_LINE = { all: 4, twoUp: 2 } as const

type StripFit = {
  // The width of the card it stands on.
  width: number
  scale: StripScale
  fontScale: number
}

type StripRowsOfProps = StripFit & { ratings: readonly Rating[] }

// One score's place in the strip, and how wide it stands.
type StripCell = { rating: Rating; width: number }

/**
 * The strip's lines of scores, each as wide on every card of a width: a quarter of the card, or
 * half of one too narrow for four across at the viewer's text size. A score alone on a second
 * line takes all of it, so the strip has no hole.
 */
export const stripRowsOf = ({
  ratings,
  width,
  scale,
  fontScale,
}: StripRowsOfProps): StripCell[][] => {
  const scored = inSourceOrder(ratings)
  const perLine = width <= scale.twoUpUpTo * fontScale ? PER_LINE.twoUp : PER_LINE.all
  // Whole points, since a line a fraction too wide is cut.
  const share = Math.floor((width - 2 * PANEL_BORDER_WIDTH) / perLine)
  return Array.from({ length: Math.ceil(scored.length / perLine) }, (_, line) => {
    const cells = scored.slice(line * perLine, (line + 1) * perLine)
    const isLeftOver = line > 0 && cells.length < perLine
    const cellWidth = isLeftOver ? (share * perLine) / cells.length : share
    return cells.map((rating) => ({ rating, width: cellWidth }))
  })
}

// How tall a strip stands, for a row of cards that holds one: nothing with no score.
export const stripHeightOf = (props: StripRowsOfProps): number => {
  const { scale, fontScale } = props
  const lines = stripRowsOf(props).length
  if (lines === 0) return 0
  const line =
    2 * scale.padding +
    linesHeightOf({ sizes: [scale.figure, scale.source], fontScale }) +
    scale.bar +
    2 * scale.gap
  return lines * line + (lines + 1) * PANEL_BORDER_WIDTH
}

type StylesOfProps = { colours: Palette; scale: StripScale }

const stylesOf = ({ colours, scale }: StylesOfProps) =>
  StyleSheet.create({
    strip: { ...panelFrameOf(colours), alignSelf: 'flex-start', borderRadius: scale.radius },
    line: { flexDirection: 'row' },
    dividedTop: { borderTopWidth: PANEL_BORDER_WIDTH, borderTopColor: colours.line },
    cell: { gap: scale.gap, padding: scale.padding },
    dividedLeft: { borderLeftWidth: PANEL_BORDER_WIDTH, borderLeftColor: colours.line },
    figure: {
      color: colours.text,
      fontSize: scale.figure,
      lineHeight: scale.figure * LINE_RATIO,
    },
    track: {
      height: scale.bar,
      borderRadius: scale.bar,
      overflow: 'hidden',
      backgroundColor: colours.track,
    },
    fill: { height: '100%', borderRadius: scale.bar },
    source: {
      color: colours.soft,
      fontSize: scale.source,
      lineHeight: scale.source * LINE_RATIO,
      fontWeight: '600',
    },
  })

type StripScoreProps = StripCell & { isFirst: boolean; styles: ReturnType<typeof stylesOf> }

const StripScore = ({ rating, width, isFirst, styles }: StripScoreProps) => (
  <View style={[styles.cell, { width }, !isFirst && styles.dividedLeft]}>
    <Text numberOfLines={1} style={styles.figure} variant={TEXT_VARIANTS.display}>
      {scoreFigure(rating)}
    </Text>
    <View style={styles.track}>
      <View
        style={[
          styles.fill,
          { width: `${scoreBarPercent(rating)}%`, backgroundColor: RATING_COLOURS[rating.source] },
        ]}
      />
    </View>
    <Text numberOfLines={1} style={styles.source}>
      {RATING_PANEL_SHARED_COPY.sources[rating.source].short}
    </Text>
  </View>
)

type RatingStripProps = { ratings: readonly Rating[]; width: number; scale: StripScale }

/**
 * Every score a title has, small enough for its card, as the web's strip: each its number over a
 * thin bar in its source's colour and the source's short name. A title with none draws nothing.
 * It takes no press and no focus of its own: the card it stands on says the scores.
 */
export const RatingStrip = ({ ratings, width, scale }: RatingStripProps) => {
  const colours = useTheme((theme) => theme.palette)
  const { fontScale } = useWindowDimensions()
  const styles = useMemo(() => stylesOf({ colours, scale }), [colours, scale])
  const rows = stripRowsOf({ ratings, width, scale, fontScale })
  return (
    rows.length > 0 && (
      <View style={styles.strip}>
        {rows.map((cells, line) => (
          <View
            key={cells[0]?.rating.source ?? line}
            style={[styles.line, line > 0 && styles.dividedTop]}
          >
            {cells.map((cell, index) => (
              <StripScore
                key={cell.rating.source}
                {...cell}
                isFirst={index === 0}
                styles={styles}
              />
            ))}
          </View>
        ))}
      </View>
    )
  )
}
