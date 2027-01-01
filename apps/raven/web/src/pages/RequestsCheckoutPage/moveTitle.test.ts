import { describe, expect, it } from 'bun:test'
import { dropIndexOf, moved } from '@/pages/RequestsCheckoutPage/moveTitle'

describe('moved', () => {
  it('moves a title down and up', () => {
    expect(moved({ titles: ['a', 'b', 'c', 'd'], from: 0, to: 2 })).toEqual(['b', 'c', 'a', 'd'])
    expect(moved({ titles: ['a', 'b', 'c', 'd'], from: 3, to: 0 })).toEqual(['d', 'a', 'b', 'c'])
  })

  it('clamps a place past either end, and leaves the list alone for a title it lacks', () => {
    expect(moved({ titles: ['a', 'b'], from: 0, to: 9 })).toEqual(['b', 'a'])
    expect(moved({ titles: ['a', 'b'], from: 1, to: -1 })).toEqual(['b', 'a'])
    expect(moved({ titles: ['a', 'b'], from: 5, to: 0 })).toEqual(['a', 'b'])
  })
})

describe('dropIndexOf', () => {
  const middles = [10, 30, 50, 70]

  it('lands after every other row the pointer has passed', () => {
    expect(dropIndexOf({ middles, from: 0, pointerY: 5 })).toBe(0)
    expect(dropIndexOf({ middles, from: 0, pointerY: 55 })).toBe(2)
    expect(dropIndexOf({ middles, from: 3, pointerY: 20 })).toBe(1)
    expect(dropIndexOf({ middles, from: 1, pointerY: 99 })).toBe(3)
  })
})
