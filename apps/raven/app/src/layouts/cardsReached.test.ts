import { describe, expect, it } from 'bun:test'

import { cardsUpTo, reachOf } from '@/layouts/cardsReached'
import { GRID_ROWS, type GridRow } from '@/layouts/gridRows'
import { CARD_SHAPES, type ShelfCard } from '@/queries/cards'
import { ROUTE_TARGETS } from '@/routes'

const card = (key: string): ShelfCard => ({
  key,
  title: key,
  line: null,
  shape: CARD_SHAPES.wide,
  picture: null,
  progress: 0,
  subject: null,
  isWatched: false,
  target: { kind: ROUTE_TARGETS.play, mediaId: 1, at: 0 },
})

const cardsRow = (keys: readonly string[]): GridRow => ({
  kind: GRID_ROWS.cards,
  key: keys.join(),
  shape: CARD_SHAPES.wide,
  hasPanels: false,
  cards: keys.map(card),
})

const ROWS: GridRow[] = [cardsRow(['a', 'b']), cardsRow(['c', 'd']), cardsRow(['e'])]

describe('cardsUpTo', () => {
  it('counts the cards of the rows up to the one named, from the first', () => {
    expect(cardsUpTo({ rows: ROWS, lastRow: -1 })).toBe(0)
    expect(cardsUpTo({ rows: ROWS, lastRow: 1 })).toBe(4)
    expect(cardsUpTo({ rows: ROWS, lastRow: 9 })).toBe(5)
  })
})

describe('reachOf', () => {
  it('reaches a screen past the furthest row in view', () => {
    const inView = [1, 2, 3].map((index) => ({ index, isViewable: true, item: null, key: '' }))
    expect(reachOf({ viewableItems: inView })).toBe(6)
    expect(reachOf({ viewableItems: [] })).toBe(-1)
  })
})
