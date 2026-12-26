import { describe, expect, it } from 'bun:test'
import { ITEM_TYPES, RATING_KINDS } from '@/contract/items'
import { RATING_SOURCES } from '@/contract/libraries'
import { isUpcomingDetails } from '@/contract/requests'
import { isUpcomingTitle, uniqueUpcomingTitles } from '@/contract/upcoming'
import { decoded } from '@/schema'

describe('uniqueUpcomingTitles', () => {
  it('keeps each movie or show once, where it first comes', () => {
    const movie = { type: ITEM_TYPES.movie, tmdbId: '1', at: 'first' }
    const show = { type: ITEM_TYPES.show, tmdbId: '1', at: 'second' }
    expect(
      uniqueUpcomingTitles([movie, show, { type: ITEM_TYPES.movie, tmdbId: '1', at: 'third' }]),
    ).toEqual([movie, show])
  })
})

const TITLE = {
  type: ITEM_TYPES.movie,
  tmdbId: '7',
  title: 'Dune: Part Three',
  released: '2026-11-02',
  poster: '/dune.jpg',
  ratings: [],
}

const DETAILS = {
  ...TITLE,
  backdrop: null,
  summary: null,
  tagline: null,
  genres: [],
  runtime: null,
  credits: [],
}

describe('the ratings of an upcoming title', () => {
  const RATINGS = [
    { source: RATING_SOURCES.imdb, kind: RATING_KINDS.audience, value: 7.8, votes: null },
  ]
  // As a server older than the ratings sends it.
  const { ratings: _ratings, ...older } = TITLE

  it('passes a list of scores, and reads an older server that sends none as an empty one', () => {
    expect(isUpcomingTitle({ ...TITLE, ratings: RATINGS })).toBe(true)
    expect(isUpcomingTitle({ ...TITLE, ratings: [{ source: 'rotten' }] })).toBe(false)
    expect(decoded({ guard: isUpcomingTitle, value: older })).toEqual(TITLE)
    expect(
      decoded({ guard: isUpcomingDetails, value: { ...DETAILS, ratings: undefined } })?.ratings,
    ).toEqual([])
  })
})

describe('the Metacritic score of an upcoming title', () => {
  it('passes a Metascore, a null and an older server that sends none', () => {
    expect(isUpcomingTitle({ ...TITLE, metacritic: 78 })).toBe(true)
    expect(isUpcomingTitle({ ...TITLE, metacritic: null })).toBe(true)
    expect(isUpcomingTitle(TITLE)).toBe(true)
    expect(isUpcomingDetails({ ...DETAILS, metacritic: 0 })).toBe(true)
    expect(isUpcomingDetails(DETAILS)).toBe(false)
    expect(decoded({ guard: isUpcomingDetails, value: DETAILS })).toEqual({
      ...DETAILS,
      metacritic: null,
    })
  })

  it('refuses a score that is no whole number out of 100', () => {
    expect(isUpcomingTitle({ ...TITLE, metacritic: 7.8 })).toBe(false)
    expect(isUpcomingTitle({ ...TITLE, metacritic: 101 })).toBe(false)
    expect(isUpcomingTitle({ ...TITLE, metacritic: '78' })).toBe(false)
    expect(isUpcomingDetails({ ...DETAILS, metacritic: -1 })).toBe(false)
  })
})
