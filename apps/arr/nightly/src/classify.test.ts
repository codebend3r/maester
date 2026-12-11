import { describe, expect, test } from 'bun:test'
import { ARR_KINDS } from '@/constants'
import {
  MOVIE_DESTINATIONS,
  MOVIE_KINDS,
  TV_DESTINATIONS,
  TV_KINDS,
  destinationPath,
  firstMovieKind,
  firstTvKind,
  movieCandidates,
  tvCandidates,
} from '@/classify'
import type { Item } from '@/types'

const item = (overrides: Partial<Item>): Item => ({
  id: 1,
  title: 'Title',
  path: '/Vermithor/TV/Requests/The Messiah',
  isMonitored: true,
  fileCount: 0,
  genres: [],
  isAnimeType: false,
  runtime: 45,
  overview: '',
  record: {},
  ...overrides,
})

describe('tvCandidates', () => {
  test('a plain drama is only tv', () => {
    expect(tvCandidates(item({ genres: ['Drama'] }))).toEqual([])
    expect(firstTvKind(item({ genres: ['Drama'] }))).toBe(TV_KINDS.tv)
  })

  test('a half hour comedy is a sitcom, a half hour action comedy is not', () => {
    expect(tvCandidates(item({ genres: ['Comedy'], runtime: 22 }))).toEqual([TV_KINDS.sitcom])
    expect(tvCandidates(item({ genres: ['Comedy', 'Action'], runtime: 30 }))).toEqual([])
  })

  test('a docuseries about anime is a documentary, not anime', () => {
    expect(tvCandidates(item({ genres: ['Anime', 'Documentary'] }))).toEqual([TV_KINDS.documentary])
  })

  test('a title that fits several kinds lists them in rank order', () => {
    expect(tvCandidates(item({ genres: ['Animation', 'Children'] }))).toEqual([
      TV_KINDS.kids,
      TV_KINDS.animation,
    ])
  })
})

describe('movies', () => {
  test('only a first genre of Documentary files as a documentary', () => {
    expect(firstMovieKind(item({ genres: ['Documentary'] }))).toBe(MOVIE_KINDS.documentary)
    expect(firstMovieKind(item({ genres: ['Crime', 'Documentary'] }))).toBe(MOVIE_KINDS.movie)
  })

  test('a second genre of Documentary, Family or Animation is a call to check', () => {
    expect(movieCandidates(item({ genres: ['Crime', 'Documentary'] }))).toEqual([
      MOVIE_KINDS.documentary,
    ])
    expect(movieCandidates(item({ genres: ['Drama'] }))).toEqual([])
  })
})

describe('destinationPath', () => {
  test('a show skips its leading article for the letter folder', () => {
    expect(
      destinationPath({
        kind: ARR_KINDS.sonarr,
        item: item({}),
        destination: TV_DESTINATIONS[TV_KINDS.tv],
      }),
    ).toBe('/Vermithor/TV/M/The Messiah')
  })

  test('a movie folder already has its article at the end, and a digit goes to #', () => {
    expect(
      destinationPath({
        kind: ARR_KINDS.radarr,
        item: item({ path: '/Meleys/Movies/Requests/Beast, The (2026)' }),
        destination: MOVIE_DESTINATIONS[MOVIE_KINDS.movie],
      }),
    ).toBe('/Meleys/Movies/B/Beast, The (2026)')
    expect(
      destinationPath({
        kind: ARR_KINDS.radarr,
        item: item({ path: '/Meleys/Movies/Requests/12 Dates of Christmas, The (2006)' }),
        destination: MOVIE_DESTINATIONS[MOVIE_KINDS.movie],
      }),
    ).toBe('/Meleys/Movies/#/12 Dates of Christmas, The (2006)')
  })

  test('a flat root takes no letter folder', () => {
    expect(
      destinationPath({
        kind: ARR_KINDS.sonarr,
        item: item({}),
        destination: TV_DESTINATIONS[TV_KINDS.mini],
      }),
    ).toBe('/Vermithor/Mini-Series/The Messiah')
  })
})
