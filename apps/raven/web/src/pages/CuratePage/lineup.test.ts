import { describe, expect, it } from 'bun:test'
import { type Hero, heroPicksOf } from '@raven/core'
import { addEntry, isInLineup, moveEntry, removeEntry, rowOf } from '@/pages/CuratePage/lineup'
import { FEATURED_SHAPES } from '@/pages/HomePage/featured'
import { heroMovie, library } from '@/test/fixtures'

const A = heroMovie({ itemId: 1, title: 'A' })
const B = heroMovie({ itemId: 2, title: 'B' })
const C = heroMovie({ itemId: 3, title: 'C' })

const idsOf = (entries: Hero): number[] => heroPicksOf(entries).map(({ id }) => id)

describe('the lineup', () => {
  it('moves an entry to another place, and leaves the lineup as it is past either end', () => {
    expect(idsOf(moveEntry({ entries: [A, B, C], from: 0, to: 2 }))).toEqual([2, 3, 1])
    expect(idsOf(moveEntry({ entries: [A, B, C], from: 2, to: 1 }))).toEqual([1, 3, 2])
    expect(idsOf(moveEntry({ entries: [A, B, C], from: 0, to: -1 }))).toEqual([1, 2, 3])
    expect(idsOf(moveEntry({ entries: [A, B, C], from: 2, to: 3 }))).toEqual([1, 2, 3])
  })

  it('removes an entry, and adds one last only once', () => {
    expect(idsOf(removeEntry({ entries: [A, B, C], index: 1 }))).toEqual([1, 3])
    expect(idsOf(addEntry({ entries: [A], entry: B }))).toEqual([1, 2])
    expect(idsOf(addEntry({ entries: [A, B], entry: A }))).toEqual([1, 2])
    expect(isInLineup({ entries: [A, B], entry: B })).toBe(true)
    expect(isInLineup({ entries: [A], entry: C })).toBe(false)
  })

  it('words a row by what it is, its year and its library', () => {
    const row = rowOf({ entry: A, libraries: [library({ id: 2, name: 'Films' })] })
    expect(row).toMatchObject({ title: 'A', detail: 'Movie · 2026 · Films' })
    expect(row.shape).toBe(FEATURED_SHAPES.poster)
  })
})
