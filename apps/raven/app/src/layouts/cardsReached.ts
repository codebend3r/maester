import { useCallback, useEffect, useState } from 'react'
import type { ListViewToken } from 'react-native'

import type { GridProps } from '@/layouts/gridKit'
import { GRID_ROWS, type GridRow } from '@/layouts/gridRows'

type CardsUpToProps = { rows: readonly GridRow[]; lastRow: number }

// How many cards the rows up to `lastRow` hold, from the first, a bucket's heading holding none.
export const cardsUpTo = ({ rows, lastRow }: CardsUpToProps): number =>
  rows
    .slice(0, lastRow + 1)
    .reduce((count, row) => count + (row.kind === GRID_ROWS.cards ? row.cards.length : 0), 0)

type ViewableRowsProps = { viewableItems: ListViewToken[] }

// The furthest row in view, and as many rows again past it: a screen of look-ahead.
export const reachOf = ({ viewableItems }: ViewableRowsProps): number => {
  const last = viewableItems.reduce((most, { index }) => Math.max(most, index ?? -1), -1)
  return last + viewableItems.length
}

type UseCardsReachedProps = {
  rows: readonly GridRow[]
  // The rows the list draws before it has scrolled, all of which count as reached.
  firstRows: number
  onCardsReached: GridProps['onCardsReached']
}

/**
 * Tells a grid's page how many of its cards, from the first, are on or near the screen, so the
 * page reads what those cards wear (a show's art) and nothing for the cards far below. The
 * reach only grows as the list scrolls, so nothing read is asked for again.
 */
export const useCardsReached = ({ rows, firstRows, onCardsReached }: UseCardsReachedProps) => {
  const [lastRow, setLastRow] = useState(firstRows - 1)
  // A list takes this handler once, so it must never change.
  const onViewableItemsChanged = useCallback(
    (viewable: ViewableRowsProps) => setLastRow((reached) => Math.max(reached, reachOf(viewable))),
    [],
  )
  const count = cardsUpTo({ rows, lastRow })
  useEffect(() => {
    onCardsReached?.(count)
  }, [count, onCardsReached])
  return { onViewableItemsChanged }
}
