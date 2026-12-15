import { describe, expect, it } from 'bun:test'

import { BREAKPOINTS, SCREEN_CLASSES, isTabletClass, screenClassOf } from '@/layouts/screenSizes'

describe('screenClassOf', () => {
  it('reads a tablet by its shorter side, held either way, and wide from 64rem across', () => {
    expect(screenClassOf({ width: 834, height: 1194 })).toBe(SCREEN_CLASSES.tablet)
    expect(screenClassOf({ width: 1194, height: 834 })).toBe(SCREEN_CLASSES.wide)
  })

  it('keeps a phone a phone when it is held sideways, wider than a tablet is narrow', () => {
    expect(screenClassOf({ width: 402, height: 874 })).toBe(SCREEN_CLASSES.phone)
    expect(screenClassOf({ width: 874, height: 402 })).toBe(SCREEN_CLASSES.phone)
  })

  it('keeps an iPad mini a tablet, held either way', () => {
    expect(screenClassOf({ width: 744, height: 1133 })).toBe(SCREEN_CLASSES.tablet)
    expect(screenClassOf({ width: 1133, height: 744 })).toBe(SCREEN_CLASSES.wide)
  })

  it("starts at a shorter side of 600 and the web's 64rem across", () => {
    expect(screenClassOf({ width: BREAKPOINTS.tablet, height: 1024 })).toBe(SCREEN_CLASSES.tablet)
    expect(screenClassOf({ width: BREAKPOINTS.tablet - 1, height: 1024 })).toBe(
      SCREEN_CLASSES.phone,
    )
    expect(screenClassOf({ width: BREAKPOINTS.wide, height: 800 })).toBe(SCREEN_CLASSES.wide)
    expect(screenClassOf({ width: BREAKPOINTS.wide - 1, height: 800 })).toBe(SCREEN_CLASSES.tablet)
  })
})

describe('isTabletClass', () => {
  it('counts a wide window as a tablet', () => {
    expect(isTabletClass(SCREEN_CLASSES.wide)).toBe(true)
    expect(isTabletClass(SCREEN_CLASSES.tablet)).toBe(true)
    expect(isTabletClass(SCREEN_CLASSES.phone)).toBe(false)
  })
})
