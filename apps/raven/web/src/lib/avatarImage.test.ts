import { describe, expect, it } from 'bun:test'
import { squareCropOf } from '@/lib/avatarImage'

describe('squareCropOf', () => {
  it('keeps the middle square of a wide picture', () => {
    expect(squareCropOf({ width: 400, height: 300 })).toEqual({ x: 50, y: 0, side: 300 })
  })

  it('keeps the middle square of a tall picture', () => {
    expect(squareCropOf({ width: 300, height: 500 })).toEqual({ x: 0, y: 100, side: 300 })
  })

  it('keeps a square picture whole', () => {
    expect(squareCropOf({ width: 256, height: 256 })).toEqual({ x: 0, y: 0, side: 256 })
  })
})
