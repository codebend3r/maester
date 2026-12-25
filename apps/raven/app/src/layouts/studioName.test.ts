import { describe, expect, it } from 'bun:test'

import { nameLookOf } from '@/layouts/studioName'

const TILE = { width: 120, height: 60 } as const

const sizeOf = (name: string): number => nameLookOf({ name, box: TILE }).fontSize

describe('nameLookOf', () => {
  it('sets a short name as large as its lines leave it, whatever it says', () => {
    expect(sizeOf('A24')).toBe(sizeOf('Hulu'))
  })

  it('sizes a name by its longest word, so none is broken across lines', () => {
    expect(sizeOf('Tall Entertainment')).toBeLessThan(sizeOf('Tall Films'))
    // Thirteen wide letters at that size stay within the box.
    expect(sizeOf('Tall Entertainment') * 13 * 0.62).toBeLessThanOrEqual(TILE.width)
  })

  it('gives a low box one line and a tall one two', () => {
    expect(nameLookOf({ name: 'Hulu', box: { width: 84, height: 24 } }).lines).toBe(1)
    expect(nameLookOf({ name: 'Hulu', box: TILE }).lines).toBe(2)
  })
})
