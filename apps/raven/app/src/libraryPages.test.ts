import { describe, expect, it } from 'bun:test'

import { LIBRARY_PAGES, isLibraryPage } from '@/libraryPages'

describe('LIBRARY_PAGES', () => {
  it("stands in the web's order", () => {
    expect(Object.keys(LIBRARY_PAGES)).toEqual([
      'library',
      'continue',
      'favourites',
      'downloads',
      'sagas',
      'studios',
      'finished',
    ])
  })
})

describe('isLibraryPage', () => {
  it('reads a page an address names, and nothing else', () => {
    expect(isLibraryPage(LIBRARY_PAGES.studios)).toBe(true)
    expect(isLibraryPage('')).toBe(false)
    expect(isLibraryPage(undefined)).toBe(false)
  })
})
