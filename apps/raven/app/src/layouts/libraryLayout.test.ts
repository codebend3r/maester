import { describe, expect, it } from 'bun:test'

import {
  LIBRARY_LAYOUTS,
  PILLS_FROM,
  libraryLayoutOf,
  pillColumnsOf,
} from '@/layouts/libraryLayout'
import { BREAKPOINTS } from '@/layouts/screenSizes'

describe('libraryLayoutOf', () => {
  it('gives a phone the picker, held upright', () => {
    expect(libraryLayoutOf(320)).toBe(LIBRARY_LAYOUTS.picker)
    expect(libraryLayoutOf(430)).toBe(LIBRARY_LAYOUTS.picker)
    expect(libraryLayoutOf(PILLS_FROM - 1)).toBe(LIBRARY_LAYOUTS.picker)
  })

  it('gives an upright iPad, or one sharing the screen, the pills', () => {
    expect(libraryLayoutOf(PILLS_FROM)).toBe(LIBRARY_LAYOUTS.pills)
    expect(libraryLayoutOf(834)).toBe(LIBRARY_LAYOUTS.pills)
    expect(libraryLayoutOf(BREAKPOINTS.wide - 1)).toBe(LIBRARY_LAYOUTS.pills)
  })

  it("gives an iPad held sideways the rail, from the web's 64rem", () => {
    expect(libraryLayoutOf(BREAKPOINTS.wide)).toBe(LIBRARY_LAYOUTS.rail)
    expect(libraryLayoutOf(1366)).toBe(LIBRARY_LAYOUTS.rail)
  })
})

describe('pillColumnsOf', () => {
  it('fits as many equal pills as the room holds, and fills it', () => {
    expect(pillColumnsOf({ room: 720, least: 168, gap: 8 })).toEqual({ columns: 4, width: 174 })
  })

  it('never lays out fewer than one column', () => {
    expect(pillColumnsOf({ room: 120, least: 168, gap: 8 })).toEqual({ columns: 1, width: 120 })
  })
})
