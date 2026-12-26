import { LIBRARY_VIEWS, type LibraryView } from '@raven/core'

import { CARD_SHAPES, type CardShape } from '@/queries/cards'
import { CARD_FACES, type SizedFace, isReadCell } from '@/queries/libraryGrid'
import { pictureHeightOf } from '@/layouts/Card'
import {
  focusCaptionHeightOf,
  focusCardWidthOf,
  focusRowCaptionHeightOf,
} from '@/layouts/FocusCard'
import { type PanelScale, panelHeightOf } from '@/layouts/PanelCard'
import { rowRatingsHeightOf } from '@/layouts/RatingPanel'
import { type StudioTileScale, studioTileHeightOf } from '@/layouts/StudioTile'
import { GRID_SIZE_COPY } from '@/layouts/copy'
import { isRowView } from '@/layouts/gridKit'
import { type CardRun, GRID_ROWS, type GridRow, gridColumnsOf } from '@/layouts/gridRows'
import { GRID_SIZES, type GridSize } from '@/stores/appPrefs'
import { linesHeightOf } from '@/layouts/textHeights'
import { TV_GUTTER, TV_SIZES, tvSize } from '@/theme/tvSizes'

// How a TV grid sizes its cards and rows: the gaps, the widths each grid size fits, and the captions.

// How wide the library's icon stands beside its name: the name's own size, larger.
export const TITLE_ICON = TV_SIZES.textXl * 1.25

const GAP = TV_SIZES.space5

// A row of the list and tiles views is at least this wide, so a TV holds three.
const LEAST_ROW_WIDTH = tvSize(480)

export const TILE_WIDTHS = {
  [CARD_SHAPES.poster]: tvSize(72),
  [CARD_SHAPES.wide]: tvSize(144),
  [CARD_SHAPES.square]: tvSize(72),
} as const

// Room above and below each row for a card grown by focus, as Home's rows leave it.
export const GROWTH_ROOM = TV_SIZES.space4

// How tall a bucket's heading row stands: the remote's control, or its title at the viewer's size.
const headerHeightOf = (fontScale: number): number =>
  Math.max(
    TV_SIZES.controlLarge,
    linesHeightOf({ sizes: [TV_SIZES.textXl], fontScale }) + 2 * TV_SIZES.tvFocusRing,
  ) + TV_SIZES.space3

// How many rows of cards a grid size fits, and the widest a card may stand as a share of a shelf's.
type GridSizeFit = { rows: number; widest: number }

/**
 * What each grid size fits: the rows of cards the list's height holds whole at the least, and the
 * widest a card may stand as a share of a shelf's. Small is three rows no wider than a shelf's
 * cards, as the sofa reads them; medium, the default, two rows of larger cards, and large one row
 * of cards larger again, each step half as wide again as the last.
 */
const GRID_SIZE_FITS = {
  [GRID_SIZES.small]: { rows: 3, widest: 1 },
  [GRID_SIZES.medium]: { rows: 2, widest: 1.5 },
  [GRID_SIZES.large]: { rows: 1, widest: 2.25 },
} as const satisfies Record<GridSize, GridSizeFit>

export const GRID_SIZE_OPTIONS = Object.values(GRID_SIZES).map((size) => ({
  key: size,
  label: GRID_SIZE_COPY.sizes[size],
}))

/**
 * Room left for a glimpse of the next row, a share of a row. The grid also widens each card a
 * little to fill its row, which makes the rows taller than planned, and this keeps them in view.
 */
const NEXT_ROW_GLIMPSE = 0.25

/**
 * Whether a grid card of `shape` wears its caption. A poster (a show's or a film's) is the
 * picture alone, its title said aloud, so more fit; an episode's still or an album's cover keeps
 * its words, which the picture does not carry.
 */
const hasCaptionOf = (shape: CardShape): boolean => shape !== CARD_SHAPES.poster

type CaptionHeightOfProps = { shape: CardShape; captionHeight: number }

// How tall a grid card's caption stands: none for a poster.
const captionHeightOf = ({ shape, captionHeight }: CaptionHeightOfProps): number =>
  hasCaptionOf(shape) ? captionHeight : 0

type CardWidthForRowsProps = {
  shape: CardShape
  listHeight: number
  // How tall the card's caption stands: none for a card drawn without one.
  captionHeight: number
  size: GridSize
}

/**
 * The widest a card of `shape` may stand for the size's rows of it and a glimpse of the next,
 * caption and room to grow included, to fit the list's height; the size's share of a shelf's
 * width where that is narrower already, or before the list is measured.
 */
const cardWidthForRows = ({
  shape,
  listHeight,
  captionHeight,
  size,
}: CardWidthForRowsProps): number => {
  const fit = GRID_SIZE_FITS[size]
  const shelfWidth = focusCardWidthOf(shape) * fit.widest
  if (listHeight <= 0) return shelfWidth
  const pictureHeight = listHeight / (fit.rows + NEXT_ROW_GLIMPSE) - captionHeight - 2 * GROWTH_ROOM
  const perWidth = pictureHeightOf({ shape, width: 1 })
  return Math.max(tvSize(1), Math.min(shelfWidth, pictureHeight / perWidth))
}

// The room between Requests' posters, whose words set them apart already.
const CAPTIONED_GAP = TV_SIZES.space4

// How many of Requests' posters stand across the screen at each grid size: seven at Medium, near 232 points each on a 1920 point screen.
const CAPTIONED_COLUMNS = {
  [GRID_SIZES.small]: 9,
  [GRID_SIZES.medium]: 7,
  [GRID_SIZES.large]: 6,
} as const satisfies Record<GridSize, number>

type CaptionedWidthOfProps = { room: number; size: GridSize }

// How wide one of Requests' posters stands, on a section's shelf and in a section's own page alike.
const captionedWidthOf = ({ room, size }: CaptionedWidthOfProps): number =>
  (room - (CAPTIONED_COLUMNS[size] - 1) * CAPTIONED_GAP) / CAPTIONED_COLUMNS[size]

// The columns of a section's shelf: more than any holds, so all of it stands in one row.
const SHELF_COLUMNS = Number.MAX_SAFE_INTEGER

// Rows drawn at once: a screen's worth of the smallest posters, with one more coming into view.
export const GRID_ROWS_AT_ONCE = 4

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

// How panels are laid out on a TV: the narrowest one stands, and how it is drawn.
type PanelFit = { least: number; scale: PanelScale }

// How a grid size draws panels on a TV: the narrowest a panel stands and its poster's width, on a 1920 point screen.
const PANEL_FITS = {
  [GRID_SIZES.small]: { least: 400, poster: 104 },
  [GRID_SIZES.medium]: { least: 520, poster: 136 },
  [GRID_SIZES.large]: { least: 680, poster: 176 },
} as const satisfies Record<GridSize, Pick<PanelFit, 'least'> & Pick<PanelScale, 'poster'>>

/**
 * How panels, the web's wide show cards, are sized on a TV for a grid size: the narrowest one
 * stands, so Medium holds three across, and how its poster, padding and words are drawn.
 */
const panelFitOf = (size: GridSize): PanelFit => {
  const fit = PANEL_FITS[size]
  return {
    least: tvSize(fit.least),
    scale: {
      poster: tvSize(fit.poster),
      padding: TV_SIZES.space3,
      gap: TV_SIZES.space4,
      radius: TV_SIZES.radiusLg,
      posterRadius: TV_SIZES.radius,
      title: TV_SIZES.textLg,
      line: TV_SIZES.text,
    },
  }
}

// What a panel's or a studio's row keeps beside the face itself: its focus ring, and the room either side of it.
const FACE_ROOM = 2 * TV_SIZES.tvFocusRing + 2 * TV_SIZES.space1

type FocusGridMetricsOfProps = {
  size: GridSize
  view: LibraryView
  // Requests' posters, which wear their words under the picture.
  hasPosterCaptions: boolean
  // The room the rows scroll in; 0 before it is measured.
  listHeight: number
  screen: { width: number; fontScale: number }
}

// How a TV grid lays its rows out: the gaps between cards, and each run's columns, widths and height.
type FocusGridMetrics = {
  gap: number
  panel: PanelScale
  // How tall a studio's tile stands at the viewer's text size.
  studioHeight: number
  hasCaption: (shape: CardShape) => boolean
  columnsOf: (run: CardRun) => number
  widthOf: (run: CardRun) => number
  heightOf: (row: GridRow) => number
}

export const focusGridMetricsOf = ({
  size,
  view,
  hasPosterCaptions,
  listHeight,
  screen: { width: screenWidth, fontScale },
}: FocusGridMetricsOfProps): FocusGridMetrics => {
  const isRows = isRowView(view)
  // Requests' posters, whose words set how many stand across; a page of rows has none.
  const isCaptioned = hasPosterCaptions && !isRows
  const captionHeight = focusCaptionHeightOf(fontScale)
  const gap = isCaptioned ? CAPTIONED_GAP : GAP
  const room = screenWidth - 2 * TV_GUTTER
  const panel = panelFitOf(size)
  const studioHeight = studioTileHeightOf({ scale: STUDIO_SCALE, fontScale })
  const leastFaces = {
    [CARD_FACES.panels]: panel.least,
    [CARD_FACES.studios]: LEAST_STUDIO_WIDTH,
  } as const satisfies Record<SizedFace, number>
  const faceHeights = {
    [CARD_FACES.panels]:
      panelHeightOf({ scale: panel.scale, fontScale }) + FACE_ROOM + TV_SIZES.space2,
    [CARD_FACES.studios]: studioHeight + FACE_ROOM,
  } as const satisfies Record<SizedFace, number>
  const columnsFit = gridColumnsOf({
    room,
    gap,
    leastOf: ({ shape, faces }) => {
      if (faces !== CARD_FACES.cards) return leastFaces[faces]
      return isRows
        ? LEAST_ROW_WIDTH
        : cardWidthForRows({
            shape,
            listHeight,
            captionHeight: captionHeightOf({ shape, captionHeight }),
            size,
          })
    },
  })
  // A section's shelf is one row whatever it holds, its cards as wide as its own page's.
  const columnsOf = (run: CardRun): number => {
    if (run.isShelf) return SHELF_COLUMNS
    return isCaptioned ? CAPTIONED_COLUMNS[size] : columnsFit.columnsOf(run)
  }
  const widthOf = (run: CardRun): number =>
    isCaptioned ? captionedWidthOf({ room, size }) : columnsFit.widthOf(run)
  const wordsHeight = linesHeightOf({ sizes: [TV_SIZES.textLg, TV_SIZES.text], fontScale })
  const heightOf = (row: GridRow): number => {
    if (row.kind !== GRID_ROWS.cards) return headerHeightOf(fontScale)
    if (row.faces !== CARD_FACES.cards) return faceHeights[row.faces]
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
      (isCaptioned
        ? focusRowCaptionHeightOf({ cells: row.cards, width, fontScale })
        : captionHeightOf({ shape: row.shape, captionHeight })) +
      2 * GROWTH_ROOM
    )
  }
  return {
    gap,
    panel: panel.scale,
    studioHeight,
    hasCaption: (shape) => hasPosterCaptions || hasCaptionOf(shape),
    columnsOf,
    widthOf,
    heightOf,
  }
}
