import { type ReactNode, useState } from 'react'
import { type LayoutChangeEvent, StyleSheet, View, useWindowDimensions } from 'react-native'

import { usePageInsets } from '@/shell/useShell'
import { useFormFactor, usePhoneHold } from '@/theme/wrenTheme'
import {
  SIZE,
  SPACE,
  FORM_FACTORS,
  type FormFactor,
  PHONE_HOLDS,
  type PhoneHold,
} from '@/theme/wrenTokens'
import { columnsFitting, tileWidthOf } from '@/ui/tileWidth'

// How many tiles a grid's row holds on each form factor.
export type GridColumns = Record<FormFactor, number>

// A grid's row, as the handoff's grids hold it: two tiles on a phone, five on a tablet.
export const GRID_COLUMNS = {
  [FORM_FACTORS.phone]: 2,
  [FORM_FACTORS.tablet]: 5,
} as const satisfies GridColumns

// How many times a grid's columns a phone fits: twice as many held sideways, so a tile keeps its size.
const HOLD_COLUMNS = {
  [PHONE_HOLDS.upright]: 1,
  [PHONE_HOLDS.sideways]: 2,
} as const satisfies Record<PhoneHold, number>

// How many of a grid's tiles a row holds on this screen, as it is held.
export const useColumnCount = (columns: GridColumns): number =>
  columns[useFormFactor()] * HOLD_COLUMNS[usePhoneHold()]

// The gap between tiles, across a row.
export const GRID_GAP = SIZE.rowGap

const styles = StyleSheet.create({
  grid: { columnGap: GRID_GAP, flexDirection: 'row', flexWrap: 'wrap', rowGap: SPACE.s5 },
})

// A grid's columns by the form factor, or a tile's width to fit as many columns of as the width holds.
type UseGridProps = { columns?: GridColumns; tile?: never } | { tile: number; columns?: never }

// The page's padding, both sides together.
const usePagePadding = (): number => {
  const { paddingLeft, paddingRight } = usePageInsets()
  return paddingLeft + paddingRight
}

// `padding` is what the grid's own measure holds beside its tiles.
type TileFitProps = UseGridProps & { padding: number }

// The columns and the tile width that fill a grid's row, from the window until it has measured itself.
const useTileFit = ({ columns = GRID_COLUMNS, tile, padding }: TileFitProps) => {
  const fixed = useColumnCount(columns)
  const guess = useWindowDimensions().width - usePagePadding()
  const [measured, setMeasured] = useState<number | null>(null)
  const width = measured === null ? guess : measured - padding
  const count = tile === undefined ? fixed : columnsFitting({ width, tile, gap: GRID_GAP })
  return {
    columns: count,
    tileWidth: tileWidthOf({ width, columns: count, gap: GRID_GAP }),
    onLayout: (event: LayoutChangeEvent) => setMeasured(event.nativeEvent.layout.width),
  }
}

/**
 * A virtualized grid's columns and tile width inside the page's padding, for a `GridList`:
 * `columns` to a row by the form factor, or, given a `tile`, as many as fit at that size,
 * stretched to fill the row. It measures the list it is handed `onLayout` by, so a
 * tablet's sidebar is never counted, and starts from the window until it has.
 */
export const useGrid = (fit: UseGridProps = {}) => useTileFit({ ...fit, padding: usePagePadding() })

// What `useGrid` lays a grid out by.
export type Grid = ReturnType<typeof useGrid>

export type RenderTileProps<T> = { item: T; width: number }

type TileGridProps<T> = UseGridProps & {
  items: readonly T[]
  keyOf: (item: T) => string | number
  renderTile: (props: RenderTileProps<T>) => ReactNode
}

/**
 * Tiles in rows filling the width they are given, a row's count by the form factor, or, given a
 * `tile`, as many as fit at that size: a short, whole grid inside a page that scrolls. It
 * measures itself, and starts from the page's width.
 */
export function TileGrid<T>({ items, keyOf, renderTile, ...fit }: TileGridProps<T>) {
  const { tileWidth, onLayout } = useTileFit({ ...fit, padding: 0 })
  return (
    <View onLayout={onLayout} style={styles.grid}>
      {tileWidth > 0 &&
        items.map((item) => (
          <View key={keyOf(item)}>{renderTile({ item, width: tileWidth })}</View>
        ))}
    </View>
  )
}
