import { describe, expect, it } from 'bun:test'

import { WREN_ICONS } from '@/icons'
import {
  LIBRARY_ICONS,
  LIBRARY_LABELS,
  LIBRARY_SEGMENTS,
  SHARED_CATEGORIES,
  SHARED_ORDER,
} from '@/library/segments'

describe('LIBRARY_ICONS', () => {
  it('draws every category, Downloads too', () => {
    expect(
      Object.values(LIBRARY_SEGMENTS).every((segment) => Object.hasOwn(LIBRARY_ICONS, segment)),
    ).toBe(true)
  })

  it('draws each category as its row does', () => {
    expect(LIBRARY_ICONS[LIBRARY_SEGMENTS.albums]).toBe(WREN_ICONS.album)
    expect(LIBRARY_ICONS[LIBRARY_SEGMENTS.unmatchedAlbums]).toBe(WREN_ICONS.alert)
    expect(LIBRARY_ICONS[LIBRARY_SEGMENTS.inProgress]).toBe(WREN_ICONS.recent)
    expect(LIBRARY_ICONS[LIBRARY_SEGMENTS.downloads]).toBe(WREN_ICONS.downloads)
  })
})

describe('categories', () => {
  it("lists the categories in Library's order, each named and drawn", () => {
    expect(SHARED_CATEGORIES.map(({ kind }) => kind)).toEqual([...SHARED_ORDER])
    expect(SHARED_CATEGORIES[0]).toEqual({
      kind: LIBRARY_SEGMENTS.albums,
      label: LIBRARY_LABELS[LIBRARY_SEGMENTS.albums],
      icon: LIBRARY_ICONS[LIBRARY_SEGMENTS.albums],
    })
  })

  it('lists every category but Downloads, which has a place of its own', () => {
    const listed: readonly string[] = SHARED_ORDER
    const missing = Object.values(LIBRARY_SEGMENTS).filter((segment) => !listed.includes(segment))
    expect(missing).toEqual([LIBRARY_SEGMENTS.downloads])
  })
})
