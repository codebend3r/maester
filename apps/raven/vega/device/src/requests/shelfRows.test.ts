import { describe, expect, it } from 'bun:test'

import { ITEM_TYPES, type RequestTitleCard } from '@raven/core'

import { isEndNear, openingCardOf, shelfRowsOf } from '@/requests/shelfRows'

const COLUMNS = 3

const cardsOf = (count: number): RequestTitleCard[] =>
  Array.from({ length: count }, (_, index) => ({
    key: `movies:${index}`,
    title: {
      type: ITEM_TYPES.movie,
      tmdbId: String(index),
      title: `Movie ${index}`,
      released: '2027-01-15',
      poster: '/poster.jpg',
      ratings: [],
    },
    notes: [],
    standing: null,
    isRequested: false,
  }))

describe('shelfRowsOf', () => {
  it('fills each row in turn, the last as long as what is left', () => {
    const rows = shelfRowsOf({ cards: cardsOf(7), columns: COLUMNS })
    expect(rows.map(({ start, cards }) => [start, cards.length])).toEqual([
      [0, 3],
      [3, 3],
      [6, 1],
    ])
  })

  it('keeps the key of a short last row once the next page fills it', () => {
    const keysOf = (count: number) =>
      shelfRowsOf({ cards: cardsOf(count), columns: COLUMNS }).map(({ key }) => key)
    expect(keysOf(14).slice(0, 3)).toEqual(keysOf(7))
  })
})

describe('isEndNear', () => {
  it('asks for more from the last two rows on, and not before', () => {
    expect(isEndNear({ cardCount: 20, columns: 7, focusedAt: 5 })).toBe(false)
    expect(isEndNear({ cardCount: 20, columns: 7, focusedAt: 6 })).toBe(true)
  })

  it('asks for more at once where there is nothing to go down through', () => {
    expect(isEndNear({ cardCount: 4, columns: 7, focusedAt: 0 })).toBe(true)
    expect(isEndNear({ cardCount: 0, columns: 7, focusedAt: 0 })).toBe(true)
  })
})

describe('openingCardOf', () => {
  it('opens on the card the page was left from, else on the first', () => {
    const cards = cardsOf(5)
    expect(openingCardOf({ cards, leftFrom: 'movies:3' })).toBe(3)
    expect(openingCardOf({ cards, leftFrom: 'movies:gone' })).toBe(0)
    expect(openingCardOf({ cards, leftFrom: null })).toBe(0)
  })
})
