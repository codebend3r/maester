import { describe, expect, it } from 'bun:test'

import { WREN_ICONS } from '@/icons'
import {
  DEVICE_CATEGORIES,
  LIBRARY_ICONS,
  LIBRARY_LABELS,
  LIBRARY_ORDER,
  LIBRARY_SEGMENTS,
  SHARED_CATEGORIES,
} from '@/library/segments'

describe('LIBRARY_ICONS', () => {
  it('draws every category Library lists', () => {
    expect(LIBRARY_ORDER.every((segment) => Object.hasOwn(LIBRARY_ICONS, segment))).toBe(true)
  })

  it('draws each category as its row does', () => {
    expect(LIBRARY_ICONS[LIBRARY_SEGMENTS.albums]).toBe(WREN_ICONS.album)
    expect(LIBRARY_ICONS[LIBRARY_SEGMENTS.unmatchedAlbums]).toBe(WREN_ICONS.alert)
    expect(LIBRARY_ICONS[LIBRARY_SEGMENTS.inProgress]).toBe(WREN_ICONS.recent)
    expect(LIBRARY_ICONS[LIBRARY_SEGMENTS.downloads]).toBe(WREN_ICONS.downloads)
  })
})

describe('categories', () => {
  it("lists a device's categories in Library's order, each named and drawn", () => {
    expect(DEVICE_CATEGORIES.map(({ kind }) => kind)).toEqual([...LIBRARY_ORDER])
    expect(DEVICE_CATEGORIES[0]).toEqual({
      kind: LIBRARY_SEGMENTS.albums,
      label: LIBRARY_LABELS[LIBRARY_SEGMENTS.albums],
      icon: LIBRARY_ICONS[LIBRARY_SEGMENTS.albums],
    })
  })

  it('leaves Downloads out of the categories a browser and a TV list', () => {
    expect(SHARED_CATEGORIES.map(({ kind }) => kind)).not.toContain(LIBRARY_SEGMENTS.downloads)
    expect(SHARED_CATEGORIES).toHaveLength(LIBRARY_ORDER.length - 1)
  })
})
