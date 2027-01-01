import { describe, expect, it } from 'bun:test'

import { pinsPlaced } from '@/queries/pinsPlaced'

const pinOf = (libraryId: number) => ({
  serverId: 'home',
  libraryId,
  pinnedAt: '2026-12-31T00:00:00.000Z',
})

const PINS = [1, 2, 3, 4].map(pinOf)

const idsOf = (pins: readonly { libraryId: number }[]) => pins.map(({ libraryId }) => libraryId)

describe('pinsPlaced', () => {
  it('drops a pin before another, whichever way it went', () => {
    expect(idsOf(pinsPlaced({ pins: PINS, pin: pinOf(1), before: pinOf(4) }))).toEqual([2, 3, 1, 4])
    expect(idsOf(pinsPlaced({ pins: PINS, pin: pinOf(4), before: pinOf(1) }))).toEqual([4, 1, 2, 3])
  })

  it('drops a pin at the end', () => {
    expect(idsOf(pinsPlaced({ pins: PINS, pin: pinOf(2), before: null }))).toEqual([1, 3, 4, 2])
  })

  it('leaves the list alone for a pin it does not hold', () => {
    expect(pinsPlaced({ pins: PINS, pin: pinOf(9), before: null })).toEqual(PINS)
    expect(pinsPlaced({ pins: PINS, pin: pinOf(1), before: pinOf(9) })).toEqual(PINS)
    const elsewhere = { serverId: 'nas', libraryId: 1 }
    expect(pinsPlaced({ pins: PINS, pin: elsewhere, before: null })).toEqual(PINS)
  })
})
