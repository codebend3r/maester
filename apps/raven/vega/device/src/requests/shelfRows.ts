import type { RequestTitleCard } from '@raven/core'

// How many rows from the last the remote is when the next page is asked for, so it lands before the end does.
const READ_AHEAD_ROWS = 2

/**
 * One row of a shelf's grid. Its key is its first card's alone, so the last row, short until the
 * next page fills it, stays the row it was and the card the remote is on is never drawn afresh.
 */
export type ShelfRow = { key: string; start: number; cards: readonly RequestTitleCard[] }

type ShelfRowsOfProps = { cards: readonly RequestTitleCard[]; columns: number }

// A shelf's cards as rows of `columns`, the last as long as what is left.
export const shelfRowsOf = ({ cards, columns }: ShelfRowsOfProps): ShelfRow[] =>
  cards.flatMap((card, index) =>
    index % columns === 0
      ? [{ key: card.key, start: index, cards: cards.slice(index, index + columns) }]
      : [],
  )

type IsEndNearProps = { cardCount: number; columns: number; focusedAt: number }

/**
 * Whether the remote, on the card at `focusedAt`, is close enough to the last row for the next
 * page. A grid too short to go down in, as hiding the requested titles can leave it, always is.
 */
export const isEndNear = ({ cardCount, columns, focusedAt }: IsEndNearProps): boolean =>
  focusedAt >= cardCount - READ_AHEAD_ROWS * columns

type OpeningCardOfProps = { cards: readonly RequestTitleCard[]; leftFrom: string | null }

// Which card the page opens on: the one it was left from if it is still there, else the first.
export const openingCardOf = ({ cards, leftFrom }: OpeningCardOfProps): number =>
  Math.max(
    0,
    cards.findIndex(({ key }) => key === leftFrom),
  )
