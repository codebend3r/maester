import type { CardShape } from '@/queries/cards'
import {
  CARD_FACES,
  type CardFaces,
  type GridCell,
  type GridSection as AnyGridSection,
  type SectionWay,
} from '@/queries/libraryGrid'

// A section as a grid lays it out, its cells read or waiting.
type GridSection = AnyGridSection<GridCell>

// A grid as a list draws it: one row at a time, a bucket's heading, a heading that leads to its section's page, or a run of cards.
export const GRID_ROWS = { header: 'header', way: 'way', cards: 'cards' } as const

/**
 * How a run of cards is drawn, which sets how many fit a row: their shape, what they are drawn as,
 * and whether they are the first of a section with a page of its own, which a TV lays out as one
 * shelf.
 */
export type CardRun = { shape: CardShape; faces: CardFaces; isShelf: boolean }

export type GridRow =
  | { kind: typeof GRID_ROWS.header; key: string; section: GridSection; isOpen: boolean }
  | { kind: typeof GRID_ROWS.way; key: string; title: string; way: SectionWay }
  | ({ kind: typeof GRID_ROWS.cards; key: string; cards: GridCell[] } & CardRun)

export type GridRowKind = GridRow['kind']

// The row of one kind, as a grid's row component for that kind draws it.
export type GridRowOf<K extends GridRowKind> = Extract<GridRow, { kind: K }>

type GridColumnsOfProps = {
  room: number
  gap: number
  leastOf: (run: CardRun) => number
}

/**
 * How a grid `room` points wide lays out each run of cards: in as many columns of at least
 * `leastOf` it as fit with `gap` between them, and never none, each card as wide as its share.
 */
export const gridColumnsOf = ({ room, gap, leastOf }: GridColumnsOfProps) => {
  const columnsOf = (run: CardRun): number =>
    Math.max(1, Math.floor((room + gap) / (leastOf(run) + gap)))
  const widthOf = (run: CardRun): number => {
    const columns = columnsOf(run)
    return (room - (columns - 1) * gap) / columns
  }
  return { columnsOf, widthOf }
}

// Whether a section folds: a bucket does; the untitled run of a plain grid and a section whose heading leads to its page never.
export const isBucket = ({ title, way }: GridSection): boolean =>
  title !== null && way === undefined

// How a section's cards are drawn.
const cardRunOf = (section: GridSection): CardRun => ({
  shape: section.shape,
  faces: section.faces ?? CARD_FACES.cards,
  isShelf: section.way !== undefined,
})

type CardRowsProps = { section: GridSection; columns: number }

const cardRows = ({ section, columns }: CardRowsProps): GridRow[] =>
  Array.from({ length: Math.ceil(section.cards.length / columns) }, (_, at) => ({
    kind: GRID_ROWS.cards,
    key: `${section.key}:${at}`,
    ...cardRunOf(section),
    cards: section.cards.slice(at * columns, (at + 1) * columns),
  }))

type GridRowsOfProps = {
  sections: readonly GridSection[]
  open: ReadonlySet<string>
  columnsOf: (run: CardRun) => number
}

// The rows of a grid: each bucket's heading, then its cards when it is open, `columnsOf` to a row; a section with a page of its own shows its heading and the first rows of its cards.
export const gridRowsOf = ({ sections, open, columnsOf }: GridRowsOfProps): GridRow[] =>
  sections.flatMap((section) => {
    const cards = cardRows({ section, columns: columnsOf(cardRunOf(section)) })
    if (section.way !== undefined) {
      const { key, title, way } = section
      return [{ kind: GRID_ROWS.way, key, title, way }, ...cards.slice(0, way.rows)]
    }
    if (!isBucket(section)) return cards
    const isOpen = open.has(section.key)
    const header: GridRow = { kind: GRID_ROWS.header, key: section.key, section, isOpen }
    return isOpen ? [header, ...cards] : [header]
  })

type JumpTargetOfProps = {
  sections: readonly GridSection[]
  keys: ReadonlySet<string>
}

// The first card the grid shows of those under a jump mark, and the section it is in.
export const jumpTargetOf = ({
  sections,
  keys,
}: JumpTargetOfProps): { section: string; card: string } | null =>
  sections
    .flatMap((section) => section.cards.map((card) => ({ section: section.key, card: card.key })))
    .find(({ card }) => keys.has(card)) ?? null

type RowOffsetsOfProps = {
  rows: readonly GridRow[]
  heightOf: (row: GridRow) => number
}

/**
 * How far down the list each row starts, its rows being of fixed heights, and after the last
 * the list's whole height: one more entry than rows, so row `i` runs from entry `i` to `i + 1`.
 */
export const rowOffsetsOf = ({ rows, heightOf }: RowOffsetsOfProps): number[] =>
  rows.reduce(
    (offsets, row) => {
      // The array is this call's own, so growing it in place keeps the sum linear.
      offsets.push((offsets.at(-1) ?? 0) + heightOf(row))
      return offsets
    },
    [0],
  )
