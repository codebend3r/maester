import { useCallback, useEffect, useMemo, useState } from 'react'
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

// The rows a list shows, from the first to the last in view.
export type RowSpan = { first: number; last: number }

// The rows in view, or null while the list says none is.
export const spanOf = ({ viewableItems }: ViewableRowsProps): RowSpan | null => {
  const rows = viewableItems.flatMap(({ index }) => (typeof index === 'number' ? [index] : []))
  if (rows.length === 0) return null
  return { first: Math.min(...rows), last: Math.max(...rows) }
}

type KeysNearProps = { rows: readonly GridRow[]; span: RowSpan }

/**
 * The keys of the cards on the rows in `span` and of as many rows again above and below them:
 * what is on the screen, and a screen of look-ahead either way.
 */
export const keysNear = ({ rows, span }: KeysNearProps): string[] => {
  const reach = span.last - span.first + 1
  return rows
    .slice(Math.max(0, span.first - reach), span.last + reach + 1)
    .flatMap((row) => (row.kind === GRID_ROWS.cards ? row.cards.map(({ key }) => key) : []))
}

type UseRowSpanProps = {
  // The rows the list draws before it has scrolled, which stand for the rows in view until it says.
  firstRows: number
}

/**
 * Where a grid's list stands: the rows in view, and the furthest row it has reached, which only
 * grows. A list takes its viewability handler once, so it never changes; `showRow` moves the span
 * to a row the grid scrolled to itself, as a jump does, before the list has said so.
 */
export const useRowSpan = ({ firstRows }: UseRowSpanProps) => {
  const [lastRow, setLastRow] = useState(firstRows - 1)
  const [span, setSpan] = useState<RowSpan>({ first: 0, last: firstRows - 1 })
  const onViewableItemsChanged = useCallback((viewable: ViewableRowsProps) => {
    setLastRow((reached) => Math.max(reached, reachOf(viewable)))
    const next = spanOf(viewable)
    if (next !== null) setSpan(next)
  }, [])
  const showRow = useCallback(
    (row: number) => setSpan((was) => ({ first: row, last: row + was.last - was.first })),
    [],
  )
  return { lastRow, span, onViewableItemsChanged, showRow }
}

type UseCardsReachedProps = {
  rows: readonly GridRow[]
  lastRow: number
  span: RowSpan
} & Pick<GridProps, 'onCardsReached' | 'onCardsShown'>

/**
 * Tells a grid's page how many of its cards, from the first, are on or near the screen, so the
 * page reads what those cards wear (a show's art) and nothing for the cards far below; and which
 * cards are on or near the screen now, so a paged listing reads only the pages that hold them.
 */
export const useCardsReached = ({
  rows,
  lastRow,
  span,
  onCardsReached,
  onCardsShown,
}: UseCardsReachedProps): void => {
  const count = cardsUpTo({ rows, lastRow })
  useEffect(() => {
    onCardsReached?.(count)
  }, [count, onCardsReached])
  // Told again only when the cards change, not on every render.
  const shownKey = keysNear({ rows, span }).join('\n')
  const shown = useMemo(() => (shownKey === '' ? [] : shownKey.split('\n')), [shownKey])
  useEffect(() => {
    onCardsShown?.(shown)
  }, [shown, onCardsShown])
}
