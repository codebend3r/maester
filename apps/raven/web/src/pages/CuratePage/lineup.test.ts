import { describe, expect, it } from 'bun:test'
import { HERO_TYPES, type Hero, type HeroEntry, heroPicksOf } from '@raven/core'
import {
  addEntry,
  holdsTitle,
  isInLineup,
  moveEntry,
  removeEntry,
  rowOf,
} from '@/pages/CuratePage/lineup'
import { FEATURED_SHAPES } from '@/pages/HomePage/featured'
import { heroMovie, library, matchedMovie, showEntry } from '@/test/fixtures'

const A = heroMovie({ itemId: 1, title: 'A' })
const B = heroMovie({ itemId: 2, title: 'B' })
const C = heroMovie({ itemId: 3, title: 'C' })

// B's other file: the same movie in 4K.
const B_4K: HeroEntry =
  B.type === HERO_TYPES.media
    ? { ...B, media: { ...B.media, id: 4002, width: 3840, height: 2160 } }
    : B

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

  it('tells a movie in the lineup from its other quality, which takes its place when added', () => {
    expect(isInLineup({ entries: [A, B], entry: B_4K })).toBe(false)
    expect(holdsTitle({ entries: [A, B], entry: B_4K })).toBe(true)
    const swapped = addEntry({ entries: [A, B, C], entry: B_4K })
    expect(idsOf(swapped)).toEqual([1, 2, 3])
    expect(heroPicksOf(swapped)[1]?.mediaId).toBe(4002)
    expect(isInLineup({ entries: swapped, entry: B_4K })).toBe(true)
  })

  it('gives a movie its quality as chips, and a key of its own for each file', () => {
    const libraries = [library({ id: 2, name: 'Films' })]
    const row = rowOf({ entry: B_4K, libraries })
    expect(row.quality).toBe('4K')
    expect(row.chips.map(({ text }) => text)).toContain('4K')
    expect(row.key).not.toBe(rowOf({ entry: B, libraries }).key)
  })

  it('tells a show in one library from the same show in another, by the quality each plays', () => {
    type InLibraryProps = { libraryId: number; width: number; height: number }

    const inLibrary = ({ libraryId, width, height }: InLibraryProps): HeroEntry => ({
      libraryId,
      type: HERO_TYPES.shows,
      line: null,
      entry: showEntry({ next: matchedMovie({ id: libraryId, libraryId, width, height }) }),
    })
    const hd = inLibrary({ libraryId: 5, width: 1920, height: 1080 })
    const uhd = inLibrary({ libraryId: 6, width: 3840, height: 2160 })
    expect(rowOf({ entry: uhd, libraries: [] }).quality).toBe('4K')
    expect(rowOf({ entry: uhd, libraries: [] }).key).not.toBe(
      rowOf({ entry: hd, libraries: [] }).key,
    )
    expect(isInLineup({ entries: [hd], entry: uhd })).toBe(false)
    expect(holdsTitle({ entries: [hd], entry: uhd })).toBe(true)
    expect(heroPicksOf(addEntry({ entries: [hd], entry: uhd }))[0]?.libraryId).toBe(6)
  })

  it('words a row by what it is, its year and its library', () => {
    const row = rowOf({ entry: A, libraries: [library({ id: 2, name: 'Films' })] })
    expect(row).toMatchObject({ title: 'A', detail: 'Movie · 2026 · Films' })
    expect(row.shape).toBe(FEATURED_SHAPES.poster)
  })
})
