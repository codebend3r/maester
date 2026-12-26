import { describe, expect, it } from 'bun:test'
import { RESOLUTIONS } from '@/media'
import {
  LIBRARY_DOWNLOADS_SORTS,
  type LibraryDownloadsSort,
  sharedResolutionOf,
  sortDownloadedTitles,
} from '@/libraryDownloads'

const TITLES = [
  { title: 'The Wire, Season 10', size: 40, newestAt: 1 },
  { title: 'Better Call Saul', size: 10, newestAt: 3 },
  { title: 'The Wire, Season 2', size: 40, newestAt: 2 },
]

const namesBy = (sort: LibraryDownloadsSort): string[] =>
  sortDownloadedTitles({ titles: TITLES, sort, factsOf: (title) => title }).map(
    ({ title }) => title,
  )

describe("a library's downloads in order", () => {
  it('puts the title downloaded last first', () => {
    expect(namesBy(LIBRARY_DOWNLOADS_SORTS.newest)).toEqual([
      'Better Call Saul',
      'The Wire, Season 2',
      'The Wire, Season 10',
    ])
  })

  it('reads names without their article, and a number in one as a number', () => {
    expect(namesBy(LIBRARY_DOWNLOADS_SORTS.title)).toEqual([
      'Better Call Saul',
      'The Wire, Season 2',
      'The Wire, Season 10',
    ])
  })

  it('puts the largest first, and those of one size by name', () => {
    expect(namesBy(LIBRARY_DOWNLOADS_SORTS.size)).toEqual([
      'The Wire, Season 2',
      'The Wire, Season 10',
      'Better Call Saul',
    ])
  })
})

describe('sharedResolutionOf', () => {
  it('names the resolution every file has, a wide 4K film included', () => {
    expect(sharedResolutionOf([3840 * 1600, 3840 * 2160])).toBe(RESOLUTIONS.uhd)
    expect(sharedResolutionOf([1920 * 800])).toBe(RESOLUTIONS.p1080)
    expect(sharedResolutionOf([7680 * 4320, 7680 * 3200])).toBe(RESOLUTIONS.uhd8k)
  })

  it('names none when the files differ or one is not known', () => {
    expect(sharedResolutionOf([3840 * 2160, 1920 * 1080])).toBeNull()
    expect(sharedResolutionOf([null])).toBeNull()
  })
})
