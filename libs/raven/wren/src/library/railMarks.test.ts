import { describe, expect, it } from 'bun:test'

import { railMarkAt } from '@/library/railMarks'

describe('railMarkAt', () => {
  it('names the mark under the finger', () => {
    expect(railMarkAt({ y: 0, height: 260, count: 26 })).toBe(0)
    expect(railMarkAt({ y: 95, height: 260, count: 26 })).toBe(9)
  })

  it('keeps to the ends for a finger past them, and to the first before the rail is measured', () => {
    expect(railMarkAt({ y: -40, height: 260, count: 26 })).toBe(0)
    expect(railMarkAt({ y: 400, height: 260, count: 26 })).toBe(25)
    expect(railMarkAt({ y: 40, height: 0, count: 26 })).toBe(0)
  })
})
