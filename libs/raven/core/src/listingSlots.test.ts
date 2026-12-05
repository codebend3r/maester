import { describe, expect, it } from 'bun:test'
import { SORT_FIELD_NAMES } from '@/contract'
import {
  listingPageOf,
  listingPageOffset,
  listingPagesOf,
  listingSlotsOf,
  stripScaleOf,
} from '@/listingSlots'
import { LISTING_PAGE } from '@/mediaListQuery'

const { size } = LISTING_PAGE

describe('listing pages', () => {
  it('numbers the pages a listing is read in and where each starts', () => {
    expect(listingPagesOf(2 * size + 1)).toEqual([0, 1, 2])
    expect(listingPagesOf(0)).toEqual([])
    expect(listingPageOf(size)).toBe(1)
    expect(listingPageOffset(2)).toBe(2 * size)
  })
})

describe('listingSlotsOf', () => {
  it('puts each read entry in its place and the stand-in in the rest', () => {
    const pages = new Map([[1, ['a', 'b']]])
    const slots = listingSlotsOf({ total: size + 3, pages, waiting: (at) => at })
    expect(slots).toHaveLength(size + 3)
    expect(slots.slice(size - 1)).toEqual([size - 1, 'a', 'b', size + 2])
  })
})

describe('stripScaleOf', () => {
  it('jumps each mark to the card in the place it names, and no mark with no place or card', () => {
    const scale = stripScaleOf({
      strip: {
        field: SORT_FIELD_NAMES.title,
        unit: null,
        marks: [
          { key: 'A', label: 'A', name: 'A', at: 0 },
          { key: 'B', label: 'B', name: 'B', at: null },
          { key: 'Z', label: 'Z', name: 'Z', at: 9 },
        ],
      },
      cardAt: (at) => (at < 5 ? `card:${at}` : null),
    })
    expect(scale.marks).toEqual([
      { key: 'A', label: 'A', name: 'A' },
      { key: 'B', label: 'B', name: 'B' },
      { key: 'Z', label: 'Z', name: 'Z' },
    ])
    expect([...scale.entries]).toEqual([['A', new Set(['card:0'])]])
  })
})
