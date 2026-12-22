import { describe, expect, it } from 'bun:test'

import { NAME_SIDES, barNamesOf } from '@/layouts/heroBar'

describe('barNamesOf', () => {
  it('names every title under its own piece while there are up to six', () => {
    expect(barNamesOf({ count: 2, at: 1 })).toEqual([
      { index: 0, side: NAME_SIDES.left, offset: 0, room: 0.5 },
      { index: 1, side: NAME_SIDES.left, offset: 0.5, room: 0.5 },
    ])
    expect(barNamesOf({ count: 6, at: 0 })).toHaveLength(6)
  })

  it('names only the title up once there are more', () => {
    expect(barNamesOf({ count: 7, at: 2 }).map(({ index }) => index)).toEqual([2])
    expect(barNamesOf({ count: 10, at: 4 }).map(({ index }) => index)).toEqual([4])
  })

  it('keeps every name on the bar, turning the last ones back from its end', () => {
    const ends = Array.from({ length: 10 }, (_, at) => barNamesOf({ count: 10, at })).flat()
    expect(ends.every(({ offset, room }) => offset + room <= 1 + Number.EPSILON)).toBe(true)
    expect(ends.at(0)?.side).toBe(NAME_SIDES.left)
    expect(ends.at(-1)).toMatchObject({ side: NAME_SIDES.right, offset: 0 })
  })

  it('names nothing for a lone title, which has no bar', () => {
    expect(barNamesOf({ count: 1, at: 0 })).toEqual([])
  })
})
