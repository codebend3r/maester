import { LIBRARY_VIEWS, type LibraryView } from '@raven/core'

import { CARD_SHAPES, type CardShape } from '@/queries/cards'
import { CARD_FACES, isReadCell } from '@/queries/libraryGrid'
import { pictureHeightOf } from '@/layouts/Card'
import { focusRowCaptionHeightOf } from '@/layouts/FocusCard'
import { rowRatingsHeightOf } from '@/layouts/RatingPanel'
import { type StudioTileScale, studioTileHeightOf } from '@/layouts/StudioTile'
import { isRowView } from '@/layouts/gridKit'
import { type CardRun, GRID_ROWS, type GridRow, gridColumnsOf } from '@/layouts/gridRows'
import { GRID_SIZES, type GridSize } from '@/stores/appPrefs'
import { linesHeightOf } from '@/layouts/textHeights'
import { TV_GUTTER, TV_SIZES, tvSize } from '@/theme/tvSizes'

// How a TV grid sizes its cards and rows: the gaps, how many stand across at each grid size, and the captions.

// How wide the library's icon stands beside its name.
export const TITLE_ICON = tvSize(48)

// The jump rail down the grid's right: wide enough for "Oct 2026" in the chip the remote is on.
export const RAIL_WIDTH = tvSize(170)

// How far the rail stands from the screen's edge, and from the last column.
export const RAIL_EDGE = tvSize(32)
const RAIL_GAP = TV_SIZES.space3

const GAP = TV_SIZES.space5

// The room between cards, whose words set them apart already.
const CARD_GAP = tvSize(28)

// A row of the list and tiles views is at least this wide, so a TV holds three.
const LEAST_ROW_WIDTH = tvSize(480)

export const TILE_WIDTHS = {
  [CARD_SHAPES.poster]: tvSize(72),
  [CARD_SHAPES.wide]: tvSize(144),
  [CARD_SHAPES.square]: tvSize(72),
} as const

// Room above and below each row for a card grown by focus, as Home's rows leave it.
export const GROWTH_ROOM = TV_SIZES.space3

// How tall a bucket's heading row stands: the remote's control, or its title at the viewer's size.
const headerHeightOf = (fontScale: number): number =>
  Math.max(
    TV_SIZES.controlLarge,
    linesHeightOf({ sizes: [TV_SIZES.textXl], fontScale }) + 2 * TV_SIZES.tvFocusRing,
  ) + TV_SIZES.space3

// How many cards of each shape stand across the screen at each grid size, Medium the default.
const CARD_COLUMNS = {
  [CARD_SHAPES.poster]: {
    [GRID_SIZES.small]: 9,
    [GRID_SIZES.medium]: 7,
    [GRID_SIZES.large]: 5,
  },
  [CARD_SHAPES.wide]: {
    [GRID_SIZES.small]: 5,
    [GRID_SIZES.medium]: 4,
    [GRID_SIZES.large]: 3,
  },
  [CARD_SHAPES.square]: {
    [GRID_SIZES.small]: 8,
    [GRID_SIZES.medium]: 6,
    [GRID_SIZES.large]: 4,
  },
} as const satisfies Record<CardShape, Record<GridSize, number>>

// The columns of a section's shelf: more than any holds, so all of it stands in one row.
const SHELF_COLUMNS = Number.MAX_SAFE_INTEGER

// Rows drawn at once: a screen's worth of posters at the default size.
export const GRID_ROWS_AT_ONCE = 3

// The narrowest a studio's tile stands, so a TV holds six across.
const LEAST_STUDIO_WIDTH = tvSize(250)

// A studio's tile from the sofa: its logo, and what it holds under it.
export const STUDIO_SCALE = {
  height: tvSize(178),
  padding: TV_SIZES.space3,
  gap: TV_SIZES.space3,
  radius: TV_SIZES.radiusLg,
  logo: { width: tvSize(176), height: tvSize(72) },
  count: TV_SIZES.textSm,
} as const satisfies StudioTileScale

// What a studio's row keeps beside the face itself: its focus ring, and the room either side of it.
const FACE_ROOM = 2 * TV_SIZES.tvFocusRing + 2 * TV_SIZES.space1

// The room right of the cards: the screen's own margin, or the jump rail's where there is one.
export const gridEndOf = (hasRail: boolean): number =>
  hasRail ? RAIL_EDGE + RAIL_WIDTH + RAIL_GAP : TV_GUTTER

const isStudios = ({ faces }: CardRun): boolean => faces === CARD_FACES.studios

type FocusGridMetricsOfProps = {
  size: GridSize
  view: LibraryView
  // Whether a jump rail stands at the right of the cards.
  hasRail: boolean
  screen: { width: number; fontScale: number }
}

// How a TV grid lays its rows out: the gaps between cards, and each run's columns, widths and height.
type FocusGridMetrics = {
  gap: number
  // How tall a studio's tile stands at the viewer's text size.
  studioHeight: number
  columnsOf: (run: CardRun) => number
  widthOf: (run: CardRun) => number
  heightOf: (row: GridRow) => number
}

export const focusGridMetricsOf = ({
  size,
  view,
  hasRail,
  screen: { width: screenWidth, fontScale },
}: FocusGridMetricsOfProps): FocusGridMetrics => {
  const isRows = isRowView(view)
  const gap = isRows ? GAP : CARD_GAP
  const room = screenWidth - TV_GUTTER - gridEndOf(hasRail)
  const studioHeight = studioTileHeightOf({ scale: STUDIO_SCALE, fontScale })
  const fitted = gridColumnsOf({
    room,
    gap,
    leastOf: (run) => (isStudios(run) ? LEAST_STUDIO_WIDTH : LEAST_ROW_WIDTH),
  })
  const isFitted = (run: CardRun): boolean => isRows || isStudios(run)
  // A section's shelf is one row whatever it holds, its cards as wide as its own page's.
  const columnsOf = (run: CardRun): number => {
    if (run.isShelf) return SHELF_COLUMNS
    return isFitted(run) ? fitted.columnsOf(run) : CARD_COLUMNS[run.shape][size]
  }
  const widthOf = (run: CardRun): number => {
    if (isFitted(run)) return fitted.widthOf(run)
    const columns = CARD_COLUMNS[run.shape][size]
    return (room - (columns - 1) * gap) / columns
  }
  const wordsHeight = linesHeightOf({ sizes: [TV_SIZES.textLg, TV_SIZES.text], fontScale })
  const heightOf = (row: GridRow): number => {
    if (row.kind !== GRID_ROWS.cards) return headerHeightOf(fontScale)
    if (isStudios(row)) return studioHeight + FACE_ROOM
    if (isRows) {
      const picture = pictureHeightOf({ shape: row.shape, width: TILE_WIDTHS[row.shape] })
      const words =
        wordsHeight +
        rowRatingsHeightOf({ cards: row.cards.filter(isReadCell), sizes: TV_SIZES, fontScale })
      return (
        Math.max(view === LIBRARY_VIEWS.tiles ? picture : 0, words) +
        TV_SIZES.space3 * 2 +
        TV_SIZES.space2
      )
    }
    const width = widthOf(row)
    return (
      pictureHeightOf({ shape: row.shape, width }) +
      focusRowCaptionHeightOf({ cells: row.cards, width, fontScale }) +
      2 * GROWTH_ROOM
    )
  }
  return { gap, studioHeight, columnsOf, widthOf, heightOf }
}
