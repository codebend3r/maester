import { describe, expect, it } from 'bun:test'
import { library as libraryOf, libraryCounts } from '@/test/fixtures'
import {
  FINISHED_LIMIT,
  LIBRARY_SECTIONS,
  type LibrarySection,
  SECTIONS,
  countText,
  isListed,
  listedCount,
  sectionFrom,
  sectionPath,
  sectionsFor,
} from '@/pages/LibraryPage/librarySections'

describe('the tabs of a library', () => {
  it('gives Sagas and Duplicates to a library matched to movies, and Studios and Not matched to any matched one', () => {
    const everything: LibrarySection[] = [
      'all',
      'in-progress',
      'favourites',
      'downloads',
      'sagas',
      'studios',
      'not-matched',
      'duplicates',
      'dolby-vision',
      'finished',
    ]
    expect(sectionsFor('movies')).toEqual(everything)
    expect(sectionsFor('familyMovies')).toEqual(everything)
    expect(sectionsFor('documentaries')).toEqual(everything)
    expect(sectionsFor('sports')).toEqual(everything)
    expect(sectionsFor('shows')).toEqual([
      'all',
      'in-progress',
      'favourites',
      'downloads',
      'studios',
      'not-matched',
      'dolby-vision',
      'finished',
    ])
    expect(sectionsFor('youtube')).toEqual([
      'all',
      'in-progress',
      'favourites',
      'downloads',
      'dolby-vision',
      'finished',
    ])
  })

  it("reads the library's opening tab from no param, a tab from its name, and nothing from anything else", () => {
    expect(sectionFrom({ param: undefined, kind: 'movies' })).toBe('all')
    expect(sectionFrom({ param: undefined, kind: 'music' })).toBe('albums')
    expect(sectionFrom({ param: 'sagas', kind: 'movies' })).toBe('sagas')
    expect(sectionFrom({ param: 'duplicates', kind: 'movies' })).toBe('duplicates')
    expect(sectionFrom({ param: 'artists', kind: 'music' })).toBe('artists')
    expect(sectionFrom({ param: 'playlists', kind: 'music' })).toBe('playlists')
    expect(sectionFrom({ param: 'unmatched-albums', kind: 'music' })).toBe('unmatched-albums')
    expect(sectionFrom({ param: 'not-matched', kind: 'music' })).toBe('not-matched')
    expect(sectionFrom({ param: 'all', kind: 'movies' })).toBeNull()
    expect(sectionFrom({ param: 'albums', kind: 'music' })).toBeNull()
    expect(sectionFrom({ param: 'history', kind: 'movies' })).toBeNull()
  })

  it("puts the opening tab at the library's own address and every other tab beneath it", () => {
    expect(sectionPath({ libraryId: 4, section: 'all' })).toBe('/libraries/4')
    expect(sectionPath({ libraryId: 4, section: 'albums' })).toBe('/libraries/4')
    expect(sectionPath({ libraryId: 4, section: 'not-matched' })).toBe('/libraries/4/not-matched')
  })

  it('gives a music library its album, artist, playlist and unmatched-album tabs', () => {
    expect(sectionsFor('music')).toEqual([
      'albums',
      'artists',
      'playlists',
      'unmatched-albums',
      'in-progress',
      'favourites',
      'downloads',
      'finished',
    ])
  })

  it("counts All from what it lists, Not matched from the library, Playlists from the account's playlists, and the rest from the account's counts once they come", () => {
    const library = { itemCount: 1204, unmatchedCount: 0, listed: 1204 }
    const counts = libraryCounts({
      inProgress: 2,
      favourites: 5,
      sagas: 3,
      studios: 18,
      duplicates: 4,
      dolbyVision: 6,
      finished: 31,
      albums: 1480,
      artists: 212,
      unmatchedAlbums: 9,
    })
    const countOf = (section: LibrarySection) =>
      countText({ section, tallies: { ...library, ...counts, playlists: 7, downloads: 8 } })
    expect(Object.values(LIBRARY_SECTIONS).map(countOf)).toEqual([
      '1,204',
      '1,480',
      '212',
      '7',
      '9',
      '2',
      '5',
      '8',
      '3',
      '18',
      '0',
      '4',
      '6',
      '31',
    ])
    const waiting = (section: LibrarySection) => countText({ section, tallies: library })
    expect(Object.values(LIBRARY_SECTIONS).map(waiting)).toEqual([
      '1,204',
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      '0',
      null,
      null,
      null,
    ])
  })

  it("counts a TV library's shows once its counts come, and any other library's files", () => {
    const tv = libraryOf({
      itemCount: 46_463,
      settings: { ...libraryOf().settings, kind: 'shows' },
    })
    const movies = libraryOf({ itemCount: 812 })
    expect(listedCount({ library: tv, counts: undefined })).toBeUndefined()
    expect(listedCount({ library: tv, counts: libraryCounts({ shows: 1203 }) })).toBe(1203)
    expect(listedCount({ library: movies, counts: libraryCounts({ shows: 1203 }) })).toBe(812)
  })

  it('shows the Studios tab only once the library has any, and never on a server that says nothing of them', () => {
    const isShown = (studios: number | undefined) =>
      isListed({ section: 'studios', tallies: libraryCounts({ studios }) })
    expect(isShown(4)).toBe(true)
    expect(isShown(0)).toBe(false)
    expect(isShown(undefined)).toBe(false)
  })

  it('shows the Dolby Vision tab only once the library holds any, and every other tab always', () => {
    const listed = (dolbyVision: number | undefined) =>
      sectionsFor('shows').filter((section) =>
        isListed({ section, tallies: libraryCounts({ dolbyVision }) }),
      )
    expect(listed(3)).toContain('dolby-vision')
    expect(listed(0)).toEqual(['all', 'in-progress', 'favourites', 'not-matched', 'finished'])
    expect(listed(undefined)).not.toContain('dolby-vision')
  })

  it('counts Recently finished up to the most it lists, and that many and more past it', () => {
    const finished = (n: number) =>
      countText({ section: 'finished', tallies: libraryCounts({ finished: n }) })
    expect(finished(FINISHED_LIMIT)).toBe('48')
    expect(finished(1500)).toBe('48+')
  })

  it('gives each library distinct tab icons', () => {
    const icons = (kind: 'movies' | 'shows' | 'music') =>
      sectionsFor(kind).map((section) => SECTIONS[section].icon)
    const kinds = ['movies', 'shows', 'music'] as const
    kinds.forEach((kind) => {
      const ownIcons = icons(kind)
      expect(new Set(ownIcons).size).toBe(ownIcons.length)
    })
  })
})
