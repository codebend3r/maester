import { describe, expect, it } from 'bun:test'

import {
  PANEL,
  POSTER,
  POSTER_GRID,
  POSTER_GROWTH,
  REQUEST_CARD,
  REQUEST_POSTER,
  SPACE,
} from '@/theme/tokens'

// The TV's screen in points.
const SCREEN = { width: 1920, height: 1080 } as const

const { gap, name, day, strip } = REQUEST_CARD

const STRIP_HEIGHT =
  2 * PANEL.frame +
  2 * strip.padding +
  strip.figure.lineHeight +
  strip.bar +
  strip.source.lineHeight +
  2 * strip.gap

// A card with its scores, then with its notes and its request's standing under them, two rows each, the tallest there is.
const SCORED = REQUEST_POSTER.height + name.lineHeight + day.lineHeight + STRIP_HEIGHT + 3 * gap
const TALLEST = SCORED + 2 * (gap + 2 * day.lineHeight)

describe("Requests' cards", () => {
  it('fill the screen between its edges, seven to a row', () => {
    const { columns, across } = POSTER_GRID
    expect(columns * REQUEST_POSTER.width + (columns - 1) * across).toBe(
      SCREEN.width - 2 * SPACE.edge,
    )
  })

  it('are 482 high with their scores, and fit the screen whole with the longest words, grown under the remote', () => {
    expect([SCORED, TALLEST]).toEqual([482, 588])
    expect(TALLEST + POSTER_GROWTH + 2 * SPACE.edge).toBeLessThan(SCREEN.height)
  })

  it('grow under the remote inside the room a shelf keeps over them', () => {
    expect(POSTER_GROWTH / 2).toBeLessThanOrEqual(SPACE.small)
    expect(1 + POSTER_GROWTH / POSTER.height).toBe(1.05)
  })
})
