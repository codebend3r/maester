import { describe, expect, it } from 'bun:test'

import { sortBadgeFitOf } from '@/layouts/sortBadgeFit'
import { INPUT_KINDS } from '@/platform/platform'

// A poster's width at each grid size on a 1920 point screen, beside a jump rail.
const SMALL = 155
const MEDIUM = 207
const LARGE = 302

const fitAt = (width: number) => sortBadgeFitOf({ input: INPUT_KINDS.focus, width, point: 1 })

describe('sortBadgeFitOf', () => {
  it('grows the ring and the pill with the poster, between what the sofa reads and a poster has room for', () => {
    expect([SMALL, MEDIUM, LARGE].map((width) => fitAt(width).ring.size)).toEqual([52, 62, 80])
    expect([SMALL, MEDIUM, LARGE].map((width) => Math.round(fitAt(width).pill.words))).toEqual([
      15, 20, 26,
    ])
  })

  it('sizes the ring in whole points, which an SVG on Android is cut to', () => {
    const rings = [SMALL, MEDIUM, LARGE].map(
      (width) =>
        sortBadgeFitOf({ input: INPUT_KINDS.focus, width: width / 2, point: 0.5 }).ring.size,
    )
    expect(rings.every(Number.isInteger)).toBe(true)
  })

  it("draws the web's ring in the hand, a little larger on a tablet's wide posters", () => {
    const rings = [96, 160, 180, 240].map(
      (width) => sortBadgeFitOf({ input: INPUT_KINDS.touch, width, point: 1 }).ring.size,
    )
    expect(rings).toEqual([40, 40, 45, 48])
  })

  it('keeps a pill inside its poster on both sides', () => {
    expect(
      [SMALL, MEDIUM, LARGE].every((width) => {
        const { inset, pill } = fitAt(width)
        return inset + pill.most <= width - inset
      }),
    ).toBe(true)
  })

  it('draws a poster half the size with a badge half the size on a TV of half the points', () => {
    const whole = fitAt(MEDIUM)
    const half = sortBadgeFitOf({ input: INPUT_KINDS.focus, width: MEDIUM / 2, point: 0.5 })
    expect(half.ring.size).toBeCloseTo(whole.ring.size / 2)
    expect(half.pill.words).toBeCloseTo(whole.pill.words / 2)
    expect(half.inset).toBeCloseTo(whole.inset / 2)
  })
})
