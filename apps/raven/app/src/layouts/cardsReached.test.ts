import { describe, expect, it } from 'bun:test'

import { cardsUpTo, keysNear, reachOf, spanOf } from '@/layouts/cardsReached'
import { GRID_ROWS, type GridRow } from '@/layouts/gridRows'
import { CARD_SHAPES, type ShelfCard } from '@/queries/cards'
import { CARD_FACES } from '@/queries/libraryGrid'
import { ROUTE_TARGETS } from '@/routes'

const card = (key: string): ShelfCard => ({
  key,
  title: key,
  line: null,
  shape: CARD_SHAPES.wide,
  picture: null,
  progress: 0,
  subject: null,
  check: null,
  target: { kind: ROUTE_TARGETS.play, mediaId: 1, at: 0 },
})

const cardsRow = (keys: readonly string[]): GridRow => ({
  kind: GRID_ROWS.cards,
  key: keys.join(),
  shape: CARD_SHAPES.wide,
  faces: CARD_FACES.cards,
  isShelf: false,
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

describe('spanOf', () => {
  it('spans the rows in view, from the first to the last', () => {
    const inView = [4, 2, 3].map((index) => ({ index, isViewable: true, item: null, key: '' }))
    expect(spanOf({ viewableItems: inView })).toEqual({ first: 2, last: 4 })
    expect(spanOf({ viewableItems: [] })).toBeNull()
  })
})

describe('keysNear', () => {
  const rows = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((key) => cardsRow([key]))

  it("names the cards in view and a span's worth of rows either side of it", () => {
    expect(keysNear({ rows, span: { first: 3, last: 3 } })).toEqual(['c', 'd', 'e'])
    expect(keysNear({ rows, span: { first: 0, last: 1 } })).toEqual(['a', 'b', 'c', 'd'])
  })
})
