import { describe, expect, it } from 'bun:test'

import { STEPS } from '@raven/core'

import { STUDIO_ROWS, studioRowsOf, swipedTo } from '@/layouts/studioKit'
import { studioPaneOf } from '@/queries/studioCards'
import { homeApi } from '@/test/homeServer'
import { BEACON, BEACON_TITLES, STUDIOS } from '@/test/studioServer'

describe('studioRowsOf', () => {
  it('puts each run of titles under its heading, a line of so many across at a time', () => {
    const { shelves } = studioPaneOf({
      studio: BEACON,
      titles: BEACON_TITLES,
      studios: STUDIOS,
      api: homeApi(),
      headersFor: () => ({}),
    })
    const rows = studioRowsOf({ shelves, columns: 1 })
    expect(rows.map(({ kind }) => kind)).toEqual([
      STUDIO_ROWS.heading,
      STUDIO_ROWS.cards,
      STUDIO_ROWS.heading,
      STUDIO_ROWS.cards,
      STUDIO_ROWS.cards,
    ])
    expect(new Set(rows.map(({ key }) => key)).size).toBe(rows.length)
  })
})

describe('swipedTo', () => {
  it('goes on to the next studio to the left, back to the one before to the right', () => {
    expect(swipedTo(-90)).toBe(STEPS.next)
    expect(swipedTo(90)).toBe(STEPS.previous)
  })

  it('springs back from a short drag', () => {
    expect(swipedTo(-40)).toBeNull()
    expect(swipedTo(40)).toBeNull()
  })
})
