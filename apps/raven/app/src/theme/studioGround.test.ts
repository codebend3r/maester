import { describe, expect, it } from 'bun:test'

import { STUDIO_COLOURS } from '@/theme/appTheme'
import { studioGroundOf, studioTintOf } from '@/theme/studioGround'

describe('studioTintOf', () => {
  it("is the studio's own colour as it is, or the stand-in for one it cannot read", () => {
    expect(studioTintOf('#a1121b')).toBe('#a1121b')
    expect(studioTintOf(null)).toBe(STUDIO_COLOURS.tint)
    expect(studioTintOf('tomato')).toBe(STUDIO_COLOURS.tint)
  })
})

describe('studioGroundOf', () => {
  it("draws the studio's colour into the near black, darker than it was", () => {
    expect(STUDIO_COLOURS.base).toBe('#0b100f')
    expect(studioGroundOf('#ff0000')).toBe('#710909')
    expect(studioGroundOf('#000000')).toBe('#060909')
  })

  it('takes the stand-in for a studio with no colour, or one it cannot read', () => {
    const standIn = studioGroundOf(STUDIO_COLOURS.tint)
    expect(studioGroundOf(null)).toBe(standIn)
    expect(studioGroundOf('tomato')).toBe(standIn)
  })
})
