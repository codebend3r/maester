import { describe, expect, it } from 'bun:test'
import { ITEM_TYPES } from '@/contract/items'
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
