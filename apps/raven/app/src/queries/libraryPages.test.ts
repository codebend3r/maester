import { describe, expect, it } from 'bun:test'
import { LISTING_PAGE, SORT_FIELD_NAMES, mediaEntryKey } from '@raven/core'

import { slotKeyOf } from '@/queries/libraryGrid'
import { indexScaleOf, pagesShownOf } from '@/queries/libraryPages'
import { ASHFALL_GATE } from '@/test/libraryServer'

const { size } = LISTING_PAGE

describe('pagesShownOf', () => {
  it('reads the first page alone until the grid says what it shows', () => {
    expect(pagesShownOf({ keys: null, total: null })).toEqual([0])
  })

  it('reads each page holding a card on or near the screen once, and no other', () => {
    const keys = [size - 1, size, size + 1, 3 * size].map(slotKeyOf)
    expect(pagesShownOf({ keys: [...keys, 'media:4'], total: 10 * size })).toEqual([0, 1, 3])
  })

  it('asks for no page past the end of the listing', () => {
    expect(pagesShownOf({ keys: [slotKeyOf(5 * size)], total: size })).toEqual([])
  })
})

describe('indexScaleOf', () => {
  it('jumps each mark to the card in the place the index names, past the shows to an unmatched file', () => {
    const scale = indexScaleOf({
      strip: {
        field: SORT_FIELD_NAMES.title,
        unit: null,
        marks: [
          { key: 'A', label: 'A', name: 'A', at: 0 },
          { key: 'B', label: 'B', name: 'B', at: null },
          { key: 'S', label: 'S', name: 'S', at: 150 },
          { key: 'Z', label: 'Z', name: 'Z', at: 200 },
        ],
      },
      total: 200,
      unmatched: [ASHFALL_GATE],
    })
    expect(scale.marks.map(({ key }) => key)).toEqual(['A', 'B', 'S', 'Z'])
    expect([...scale.entries]).toEqual([
      ['A', new Set([slotKeyOf(0)])],
      ['S', new Set([slotKeyOf(150)])],
      ['Z', new Set([mediaEntryKey(ASHFALL_GATE)])],
    ])
  })
})
