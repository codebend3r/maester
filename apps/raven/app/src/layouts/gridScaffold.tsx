import { KeyedView, type ViewOf, type ViewsOf } from '@raven/ui/headless'
import { type ComponentType, type ReactElement, useState } from 'react'
import { type LayoutChangeEvent, View } from 'react-native'

import type { ShelfCard } from '@/queries/cards'
import { type GridCell, isWaitingCell } from '@/queries/libraryGrid'
import { type CardLayout, type GridProps, cardLayoutOf } from '@/layouts/gridKit'
import {
  type CardRun,
  GRID_ROWS,
  type GridRow,
  type GridRowKind,
  type GridRowOf,
} from '@/layouts/gridRows'

// What every grid's rows read beyond the row itself; each kit adds its own.
type ScaffoldContext = {
  view: GridProps['view']
  // The room between a run's cards.
  gap: number
  heightOf: (row: GridRow) => number
  widthOf: (run: CardRun) => number
}

export type GridCellProps<Context> = { card: ShelfCard; width: number; grid: Context }

export type GridRowPartProps<K extends GridRowKind, Context> = {
  row: GridRowOf<K>
  grid: Context
}

export type CardsFrameProps = {
  // How the run lays its cards out.
  layout: CardLayout
  // Whether the run is the first of a section with a page of its own.
  isShelf: boolean
  gap: number
  height: number
  // The run's cards, one element each.
  children: ReactElement[]
}

type GridScaffoldProps<Context> = {
  // How a read card is drawn, by how its run lays cards out.
  cells: Record<CardLayout, ComponentType<GridCellProps<Context>>>
  // A bucket's heading, pressed to open or fold it.
  BucketRow: ComponentType<GridRowPartProps<typeof GRID_ROWS.header, Context>>
  // The heading of a section with a page of its own, pressed to open that page.
  WayRow: ComponentType<GridRowPartProps<typeof GRID_ROWS.way, Context>>
  // What a run of cards stands in, as tall as its row.
  CardsFrame: ComponentType<CardsFrameProps>
}

type GridRowViewProps<Context> = { row: GridRow; grid: Context }

/**
 * The rows both grid kits draw, the same under the thumb and on a TV: a run of cards, each place
 * its card once its page is read and an empty card its width until then, and a section's heading,
 * each row drawn by its kind. A kit hands in how it draws a card, a run and each heading.
 */
export const gridScaffoldFor = <Context extends ScaffoldContext>({
  cells,
  BucketRow,
  WayRow,
  CardsFrame,
}: GridScaffoldProps<Context>): ComponentType<GridRowViewProps<Context>> => {
  type ReadSlotProps = GridCellProps<Context> & { layout: CardLayout }

  // A card that is read, drawn as its run lays cards out.
  const ReadSlot = ({ layout, ...cell }: ReadSlotProps) => {
    const Cell = cells[layout]
    return <Cell {...cell} />
  }

  type WaitingSlotProps = { width: number }

  /**
   * A place whose page is not read yet: an empty card its width in a row its height, so nothing
   * moves as it fills, and which the remote cannot land on.
   */
  const WaitingSlot = ({ width }: WaitingSlotProps) => <View style={{ width }} />

  // What a place in a row draws: its card once read, the empty card until then.
  const SLOT_KINDS = { read: 'read', waiting: 'waiting' } as const

  type SlotViewsProps = {
    [SLOT_KINDS.read]: ReadSlotProps
    [SLOT_KINDS.waiting]: WaitingSlotProps
  }

  const SLOT_VIEWS = {
    [SLOT_KINDS.read]: ReadSlot,
    [SLOT_KINDS.waiting]: WaitingSlot,
  } as const satisfies ViewsOf<SlotViewsProps>

  type SlotViewOfProps = { cell: GridCell; width: number; grid: Context; layout: CardLayout }

  const slotViewOf = ({ cell, width, grid, layout }: SlotViewOfProps): ViewOf<SlotViewsProps> =>
    isWaitingCell(cell)
      ? { key: SLOT_KINDS.waiting, props: { width } }
      : { key: SLOT_KINDS.read, props: { card: cell, width, grid, layout } }

  type CardsRowProps = GridRowPartProps<typeof GRID_ROWS.cards, Context>

  // A run of cards across the grid.
  const CardsRow = ({ row, grid }: CardsRowProps) => {
    const layout = cardLayoutOf({ view: grid.view, faces: row.faces })
    const width = grid.widthOf(row)
    return (
      <CardsFrame gap={grid.gap} height={grid.heightOf(row)} isShelf={row.isShelf} layout={layout}>
        {row.cards.map((cell) => (
          <KeyedView<SlotViewsProps>
            key={cell.key}
            view={slotViewOf({ cell, width, grid, layout })}
            views={SLOT_VIEWS}
          />
        ))}
      </CardsFrame>
    )
  }

  // Each row kind's view props, or only `Keys`' for a builder generic over the kind.
  type GridRowViewsProps<Keys extends GridRowKind = GridRowKind> = {
    [K in Keys]: GridRowPartProps<K, Context>
  }

  const GRID_ROW_VIEWS = {
    [GRID_ROWS.header]: BucketRow,
    [GRID_ROWS.way]: WayRow,
    [GRID_ROWS.cards]: CardsRow,
  } as const satisfies ViewsOf<GridRowViewsProps>

  type GridRowViewOfProps<K extends GridRowKind> = GridRowPartProps<K, Context> & { kind: K }

  // A row of the grid as its kind's view, so each view is handed its own kind of row.
  const gridRowViewOf = <K extends GridRowKind>({
    kind,
    row,
    grid,
  }: GridRowViewOfProps<K>): ViewOf<GridRowViewsProps<K>, K> => ({
    key: kind,
    props: { row, grid },
  })

  return ({ row, grid }: GridRowViewProps<Context>) => (
    <KeyedView<GridRowViewsProps>
      view={gridRowViewOf({ grid, kind: row.kind, row })}
      views={GRID_ROW_VIEWS}
    />
  )
}

type MeasuredWidthProps = {
  // The width the section is taken to have until it is laid out.
  fallback: number
}

/**
 * The width a section has for its cards: `fallback` until it is laid out, then what it
 * measures, which also takes the side insets held sideways out.
 */
export const useMeasuredWidth = ({ fallback }: MeasuredWidthProps) => {
  const [measured, setMeasured] = useState<number | null>(null)
  const onLayout = (event: LayoutChangeEvent) => setMeasured(event.nativeEvent.layout.width)
  return { width: measured ?? fallback, onLayout }
}

type ColumnWidthOfProps = {
  width: number
  columns: number
  gap: number
  // Whether to round down: tvOS rounds to whole pixels, and two halves a fraction too wide wrapped to one column.
  shouldRound: boolean
}

// A column's width when `columns` share `width` with `gap` between them.
export const columnWidthOf = ({ width, columns, gap, shouldRound }: ColumnWidthOfProps): number => {
  const share = (width - gap * (columns - 1)) / columns
  return shouldRound ? Math.floor(share) : share
}
