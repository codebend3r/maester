import { STANDING_TONES, type StandingTone } from '@raven/core'
import { StyleSheet, View } from 'react-native'

import type { CaptionScale } from '@/layouts/captionScales'
import { RatingStrip, stripHeightOf } from '@/layouts/RatingStrip'
import { ReleaseLine } from '@/layouts/ReleaseLine'
import { Text } from '@/layouts/Text'
import { LINE_RATIO, linesHeightOf } from '@/layouts/textHeights'
import type { ShelfCard } from '@/queries/cards'
import { type GridCell, isReadCell } from '@/queries/libraryGrid'
import type { UpcomingFacts } from '@/queries/upcomingFacts'
import type { Palette } from '@/theme/appTheme'
import { themedStyles, useTheme } from '@/theme/useTheme'

type CaptionFit = {
  // The width of the poster it stands under.
  width: number
  scale: CaptionScale
  fontScale: number
}

type CaptionHeightOfProps = CaptionFit & { facts: UpcomingFacts }

// How tall a poster's words stand: its name and its day, then its scores, its notes and where its request stands, those it has.
const captionHeightOf = ({ facts, width, scale, fontScale }: CaptionHeightOfProps): number => {
  const lines = [
    scale.name,
    scale.day,
    ...facts.notes.map(() => scale.day),
    ...(facts.standing === null ? [] : [scale.day]),
  ]
  const strip = stripHeightOf({ ratings: facts.ratings, width, scale: scale.strip, fontScale })
  const parts = lines.length + (strip > 0 ? 1 : 0)
  return linesHeightOf({ sizes: lines, fontScale }) + strip + (parts - 1) * scale.gap
}

type RowCaptionHeightOfProps = CaptionFit & { cells: readonly GridCell[] }

/**
 * How tall the words under a row of Requests' posters stand, which is its fullest one's; null for
 * a row of any other cards.
 */
export const upcomingRowHeightOf = ({ cells, ...fit }: RowCaptionHeightOfProps): number | null => {
  const heights = cells
    .filter(isReadCell)
    .flatMap(({ upcoming }) => (upcoming ? [captionHeightOf({ facts: upcoming, ...fit })] : []))
  return heights.length === 0 ? null : Math.max(...heights)
}

const STANDING_COLOURS = {
  [STANDING_TONES.good]: 'good',
  [STANDING_TONES.waiting]: 'notice',
  [STANDING_TONES.quiet]: 'muted',
} as const satisfies Record<StandingTone, keyof Palette>

type UpcomingCaptionProps = {
  title: ShelfCard['title']
  facts: UpcomingFacts
  width: number
  scale: CaptionScale
}

/**
 * What stands under a poster on Requests, the web's card top to bottom: the title's name, the day
 * it comes out, its scores in one small strip, its notes, then where its request stands. Each is
 * one line, so a row's height is known before it is drawn.
 */
export const UpcomingCaption = ({ title, facts, width, scale }: UpcomingCaptionProps) => {
  const colours = useTheme((theme) => theme.palette)
  const styles = useStyles()
  const { released, ratings, notes, standing } = facts
  const line = { fontSize: scale.day, lineHeight: scale.day * LINE_RATIO }
  return (
    <View style={{ gap: scale.gap }}>
      <Text
        numberOfLines={1}
        style={[styles.name, { fontSize: scale.name, lineHeight: scale.name * LINE_RATIO }]}
      >
        {title}
      </Text>
      <ReleaseLine released={released} size={scale.day} word={scale.word} />
      <RatingStrip ratings={ratings} scale={scale.strip} width={width} />
      {notes.map((note) => (
        <Text key={note} numberOfLines={1} style={[styles.note, line]}>
          {note}
        </Text>
      ))}
      {standing !== null && (
        <View style={[styles.standing, { gap: scale.gap }]}>
          <View
            style={{
              width: scale.dot,
              height: scale.dot,
              borderRadius: scale.dot,
              backgroundColor: colours[STANDING_COLOURS[standing.tone]],
            }}
          />
          <Text numberOfLines={1} style={[styles.standingWords, line]}>
            {standing.label}
          </Text>
        </View>
      )}
    </View>
  )
}

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    name: { color: colours.text, fontWeight: '500' },
    note: { color: colours.muted },
    standing: { flexDirection: 'row', alignItems: 'center' },
    standingWords: { flexShrink: 1, color: colours.text, fontWeight: '500' },
  }),
)
