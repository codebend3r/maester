import type { ReactElement, Ref } from 'react'
import { FlatList, type FlatListProps, View } from 'react-native'

import { themedStyles } from '@/theme/wrenTheme'
import { GRID_GAP, type Grid, type RenderTileProps } from '@/ui/TileGrid'
import { rowsOf } from '@/ui/tileWidth'

/**
 * How many screens of a long grid a list keeps drawn: the one showing and two either side, so a
 * cover is asked for only near the screen rather than ten screens ahead, as React Native's default.
 */
const GRID_WINDOW = 5

const useStyles = themedStyles(() => ({ row: { flexDirection: 'row', gap: GRID_GAP } }))

type GridRow<T> = readonly T[]

// What a `GridList`'s ref holds, to scroll it by.
export type GridListHandle<T> = FlatList<GridRow<T>>

// What a list draws around its rows, handed to the `FlatList` as it is.
type ListFrameProps<T> = Pick<
  FlatListProps<GridRow<T>>,
  | 'ItemSeparatorComponent'
  | 'ListEmptyComponent'
  | 'ListHeaderComponent'
  | 'contentContainerStyle'
  | 'keyboardDismissMode'
  | 'keyboardShouldPersistTaps'
  | 'showsVerticalScrollIndicator'
  | 'style'
>

type GridListProps<T> = ListFrameProps<T> & {
  items: readonly T[]
  // Its columns and its tiles' width, from `useGrid`.
  grid: Grid
  keyOf: (item: T) => string | number
  renderTile: (props: RenderTileProps<T>) => ReactElement
  ref?: Ref<GridListHandle<T>>
}

/**
 * A long grid of tiles that scrolls. It draws its own rows because a `FlatList` of `numColumns`
 * has to be made again whenever its columns change, so turning the device would lose the place
 * scrolled to and close a sheet its header had open.
 */
export function GridList<T>({ items, grid, keyOf, renderTile, ref, ...frame }: GridListProps<T>) {
  const styles = useStyles()
  return (
    <FlatList
      {...frame}
      data={rowsOf({ items, columns: grid.columns })}
      // A row is its place, so one short of tiles is not drawn afresh as more arrive to fill it.
      keyExtractor={(_row, at) => String(at)}
      onLayout={grid.onLayout}
      ref={ref}
      renderItem={({ item: row }) => (
        <View style={styles.row}>
          {row.map((item) => (
            <View key={keyOf(item)}>{renderTile({ item, width: grid.tileWidth })}</View>
          ))}
        </View>
      )}
      windowSize={GRID_WINDOW}
    />
  )
}
