import { describe, expect, it } from 'bun:test'
import { LETTERS, MEDIA_SORTS, type MediaSort, RATING_SOURCES, jumpScale } from '@raven/core'

import { JUMP_MARK_HEIGHTS, fitJumpMarks, stripWidthOf } from '@/layouts/jumpMarks'
import { ASHFALL_GATE, BUSBOYS, NIGHT_TRAIN } from '@/test/libraryServer'

const scaleFor = (sort: MediaSort) => {
  const scale = jumpScale({
    sort,
    files: [ASHFALL_GATE, BUSBOYS, NIGHT_TRAIN],
    source: RATING_SOURCES.tmdb,
  })
  if (scale === null) throw new Error('No scale')
  return scale
}

const letters = () => scaleFor(MEDIA_SORTS.title)

// A mark's label at the default text size: 12.8 points (0.8rem), set 1.25 lines tall.
const LABEL = 16

describe('stripWidthOf', () => {
  const sizes = { labelSize: 12.8, padding: 4, least: 32 } as const

  it('stands as wide as a finger needs for letters, and wider for months and years', () => {
    expect(stripWidthOf({ scale: letters(), ...sizes })).toBe(sizes.least)
    expect(stripWidthOf({ scale: scaleFor(MEDIA_SORTS.added), ...sizes })).toBeGreaterThan(60)
  })

  it("grows with the viewer's text size", () => {
    const scale = scaleFor(MEDIA_SORTS.added)
    const normal = stripWidthOf({ scale, ...sizes })
    expect(stripWidthOf({ scale, ...sizes, labelSize: 2 * sizes.labelSize })).toBeGreaterThan(
      normal,
    )
  })
})

describe('fitJumpMarks', () => {
  it("gives each mark the alphabet's share of the room, at most the web's 40rem over 27", () => {
    const fitted = fitJumpMarks({ scale: letters(), room: 748, labelHeight: LABEL })
    expect(fitted.marks).toHaveLength(LETTERS.length)
    expect(fitted.height).toBe(JUMP_MARK_HEIGHTS.most)
    expect(JUMP_MARK_HEIGHTS.most).toBeCloseTo((40 * 16) / 27)
  })

  it('shrinks the marks to fit a shorter room, down to the least a finger can press', () => {
    const fitted = fitJumpMarks({ scale: letters(), room: 600, labelHeight: LABEL })
    expect(fitted.marks).toHaveLength(LETTERS.length)
    expect(fitted.height).toBeCloseTo(600 / 27)
    expect(fitted.height).toBeGreaterThanOrEqual(JUMP_MARK_HEIGHTS.least)
  })

  it('keeps each mark to the cards under it, and none for a mark no card is under', () => {
    const { marks } = fitJumpMarks({ scale: letters(), room: 748, labelHeight: LABEL })
    const byLabel = (label: string) => marks.find((mark) => mark.label === label)
    expect([...(byLabel('B')?.keys ?? [])]).toEqual(['media:31'])
    expect(byLabel('C')!.keys).toBeNull()
  })

  it("gathers neighbouring marks into one where a phone held sideways can't fit them all", () => {
    const room = 360
    const fitted = fitJumpMarks({ scale: letters(), room, labelHeight: LABEL })
    expect(fitted.height).toBeGreaterThanOrEqual(JUMP_MARK_HEIGHTS.least)
    expect(fitted.marks.length * fitted.height).toBeLessThanOrEqual(room)
    expect(fitted.marks).toHaveLength(14)
    const [first, second] = fitted.marks
    expect(first).toMatchObject({ label: '#', name: 'Numbers and symbols to A' })
    expect([...(first?.keys ?? [])]).toEqual(['media:30'])
    expect(second).toMatchObject({ label: 'B', name: 'B to C' })
    expect([...(second?.keys ?? [])]).toEqual(['media:31'])
    expect(fitted.marks.at(6)).toMatchObject({ label: 'L', name: 'L to M', keys: null })
    expect([...(fitted.marks.at(7)?.keys ?? [])]).toEqual(['media:32'])
    expect(fitted.marks.at(-1)).toMatchObject({ label: 'Z', name: 'Z' })
  })

  it('gives a short strip the least height rather than collapse it when it fits', () => {
    const scale = { ...letters(), marks: letters().marks.slice(0, 5) }
    const fitted = fitJumpMarks({ scale, room: 360, labelHeight: LABEL })
    expect(fitted.marks).toHaveLength(5)
    expect(fitted.height).toBe(JUMP_MARK_HEIGHTS.least)
  })

  it("stands each mark as tall as its label at the viewer's larger text, gathering them sooner", () => {
    const fitted = fitJumpMarks({ scale: letters(), room: 748, labelHeight: 30 })
    expect(fitted.height).toBe(30)
    expect(fitted.marks).toHaveLength(14)
    expect(fitted.marks.length * fitted.height).toBeLessThanOrEqual(748)
  })
})
