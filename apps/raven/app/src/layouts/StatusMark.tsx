import { USER_RATING_RANGE } from '@raven/core'
import { Icon } from '@raven/native'
import { MARK_TONES, type MarkTone } from '@raven/ui/headless'
import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import Svg, { Circle } from 'react-native-svg'

import { ITEM_RATING_COPY } from '@/layouts/copy'
import type { ItemMark } from '@/layouts/itemKit'
import { Text } from '@/layouts/Text'
import { PANEL_BORDER_WIDTH } from '@/layouts/RatingPanel'
import { LINE_RATIO } from '@/layouts/textHeights'
import { OPACITIES, type Palette, type Sizes } from '@/theme/appTheme'

// How thick a ring's line stands, as a share of the ring's width.
const RING_LINE_SHARE = 0.1

// How large the figure inside the rating's ring and the empty ring's word stand, as shares of its width.
const RING_FIGURE_SHARE = 0.36
const RING_WORD_SHARE = 0.28

// How wide the small ring of a video in progress stands beside its percentage, against the word's size.
const SPOT_RING_SHARE = 1.1

/**
 * The inks a status panel's cell is drawn in, a mark's by its tone (on in the bright accent,
 * part way in the main ink, which the figure in the rating's ring wears too, off in the quiet
 * ink, the empty ring's too), then the rest of a ring's round and the caption: at rest the
 * theme's own, and on a TV's focused cell, which is filled light, the ground's dark ink.
 */
export type MarkInks = Record<MarkTone, string> & { track: string; caption: string }

// A cell's inks at rest, from the theme's palette.
export const restingInksOf = (colours: Palette): MarkInks => ({
  [MARK_TONES.on]: colours.played,
  [MARK_TONES.partial]: colours.text,
  [MARK_TONES.off]: colours.muted,
  track: colours.track,
  caption: colours.soft,
})

// A cell's inks on a TV's focused cell: dark on its light fill, the bright accent kept for a mark that is on.
export const focusedInksOf = (colours: Palette): MarkInks => ({
  [MARK_TONES.on]: colours.accent,
  [MARK_TONES.partial]: colours.ground,
  [MARK_TONES.off]: colours.ground,
  track: colours.muted,
  caption: colours.ground,
})

/**
 * What keeps a cell's own drawing, its value and its caption, from a screen reader and from the
 * end to end flows, on Apple and on Android: the cell's label and value already say both, and a
 * caption reading "Watched" would pass for the mark that says it is.
 */
const UNREAD = {
  accessibilityElementsHidden: true,
  importantForAccessibility: 'no-hide-descendants',
} as const

// A mark's word as its cell's value, read after its label ("Mark watched, 45%"); none for the heart alone.
export const markValueOf = (mark: Pick<ItemMark, 'word'>) =>
  mark.word === null ? undefined : { text: mark.word }

type RingProps = {
  size: number
  // How far round the arc goes, from 0 to 1.
  share: number
  arc: string
  track: string
}

// A ring whose arc runs clockwise from the top as far round as `share`, over the rest of its round.
const Ring = ({ size, share, arc, track }: RingProps) => {
  const line = size * RING_LINE_SHARE
  const centre = size / 2
  const radius = centre - line / 2
  const round = 2 * Math.PI * radius
  return (
    <Svg height={size} width={size}>
      <Circle cx={centre} cy={centre} fill="none" r={radius} stroke={track} strokeWidth={line} />
      {share > 0 && (
        <Circle
          cx={centre}
          cy={centre}
          fill="none"
          r={radius}
          stroke={arc}
          strokeDasharray={[round * Math.min(1, share), round]}
          strokeLinecap="round"
          strokeWidth={line}
          transform={`rotate(-90 ${centre} ${centre})`}
        />
      )}
    </Svg>
  )
}

type RatingRingProps = {
  // The account's mark, from 0 to 100; null for a title with none.
  value: number | null
  size: number
  inks: MarkInks
}

/**
 * The account's own mark as the status panel shows it: a ring filled as far round as the mark
 * goes with its number inside, or an empty outline reading Rate while the title has none.
 */
export const RatingRing = ({ value, size, inks }: RatingRingProps) => (
  <View style={[styles.ring, { width: size, height: size }]}>
    <View style={StyleSheet.absoluteFill}>
      <Ring
        arc={inks.on}
        share={(value ?? 0) / USER_RATING_RANGE.max}
        size={size}
        track={value === null ? inks.off : inks.track}
      />
    </View>
    {value !== null && (
      <Text style={[styles.figure, { color: inks.partial, fontSize: size * RING_FIGURE_SHARE }]}>
        {value}
      </Text>
    )}
    {value === null && (
      <Text style={[styles.figure, { color: inks.off, fontSize: size * RING_WORD_SHARE }]}>
        {ITEM_RATING_COPY.rate}
      </Text>
    )}
  </View>
)

type MarkValueProps = {
  mark: Pick<ItemMark, 'icon' | 'word' | 'tone' | 'progress'>
  // The scale it is drawn at: the touch layouts' `SIZES`, or a TV's `TV_SIZES`.
  sizes: Sizes
  inks: MarkInks
}

/**
 * A mark's value as its cell shows it over the caption: its icon with its word beside it, or,
 * for a video in progress, a small ring of how far through it is beside the percentage.
 */
export const MarkValue = ({ mark, sizes, inks }: MarkValueProps) => {
  const ink = inks[mark.tone]
  return (
    <>
      {mark.progress === null && <Icon colour={ink} name={mark.icon} size={sizes.textLg} />}
      {mark.progress !== null && (
        <Ring
          arc={ink}
          share={mark.progress}
          size={sizes.text * SPOT_RING_SHARE}
          track={inks.track}
        />
      )}
      {mark.word !== null && (
        <Text style={[styles.word, { color: ink, fontSize: sizes.text }]}>{mark.word}</Text>
      )}
    </>
  )
}

type CellStylesOfProps = { colours: Palette; sizes: Sizes }

/**
 * What a status panel's cell wears on every device, at the layout's scale: the value's line,
 * 32 points tall under the thumb as the web's, centred over its caption in capitals, and the
 * hairlines between cells.
 */
export const cellStylesOf = ({ colours, sizes }: CellStylesOfProps) =>
  StyleSheet.create({
    cell: {
      alignItems: 'center',
      gap: sizes.space0,
      paddingVertical: sizes.space2,
      paddingHorizontal: sizes.space3,
    },
    value: {
      height: sizes.space5,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: sizes.space1,
    },
    caption: {
      fontSize: sizes.textXs,
      lineHeight: sizes.textXs * LINE_RATIO,
      fontWeight: '600',
      letterSpacing: 1,
      textTransform: 'uppercase',
    },
    dividedLeft: { borderLeftWidth: PANEL_BORDER_WIDTH, borderLeftColor: colours.line },
    dividedTop: { borderTopWidth: PANEL_BORDER_WIDTH, borderTopColor: colours.line },
    disabled: { opacity: OPACITIES.disabled },
  })

type CellFaceProps = {
  caption: string
  inks: MarkInks
  styles: Pick<ReturnType<typeof cellStylesOf>, 'value' | 'caption'>
  children: ReactNode
}

// What every cell shows: its value on its line over its caption, both kept from a screen reader.
export const CellFace = ({ caption, inks, styles: cell, children }: CellFaceProps) => (
  <>
    <View {...UNREAD} style={cell.value}>
      {children}
    </View>
    <Text {...UNREAD} numberOfLines={1} style={[cell.caption, { color: inks.caption }]}>
      {caption}
    </Text>
  </>
)

const styles = StyleSheet.create({
  ring: { alignItems: 'center', justifyContent: 'center' },
  figure: { fontWeight: 'bold' },
  word: { fontWeight: '600' },
})
