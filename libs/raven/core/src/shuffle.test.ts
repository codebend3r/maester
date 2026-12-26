import { describe, expect, it } from 'bun:test'
import { fnv1a, shuffleChoices, shuffled } from '@/shuffle'
import { mediaItem, showEntry } from '@/test/fixtures'

describe('shuffled', () => {
  it('keeps every item, in the order the die deals them', () => {
    expect(shuffled({ items: [1, 2, 3], roll: () => 0 })).toEqual([3, 2, 1])
  })

  it('leaves the items it is given as they were', () => {
    const items = Object.freeze([1, 2, 3])
    expect(shuffled({ items, roll: () => 0.5 })).toEqual([1, 3, 2])
    expect(items).toEqual([1, 2, 3])
  })
})

describe('fnv1a', () => {
  it('hashes text to the published FNV-1a values', () => {
    expect(fnv1a('')).toBe(2_166_136_261)
    expect(fnv1a('a')).toBe(0xe40c292c)
    expect(fnv1a('foobar')).toBe(0xbf9cf968)
  })
})

describe('shuffleChoices', () => {
  it("deals each show's next episode, then every file", () => {
    const next = mediaItem({ id: 1 })
    const file = mediaItem({ id: 2 })
    const choices = shuffleChoices({
      shows: [showEntry({ next }), showEntry({ next: null })],
      files: [file],
    })
    expect(choices.map(({ id }) => id)).toEqual([1, 2])
  })
})
