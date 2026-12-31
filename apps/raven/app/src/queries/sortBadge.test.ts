import { describe, expect, it } from 'bun:test'
import {
  MEDIA_SORTS,
  type MediaSort,
  RATING_KINDS,
  RATING_SOURCES,
  type Rating,
  type SortBadgeFact,
} from '@raven/core'

import {
  SORT_BADGES,
  type SortBadge,
  scoreOnlyOf,
  sortBadgeOf,
  sortBadgeSaidOf,
} from '@/queries/sortBadge'

const METASCORE: Rating = {
  source: RATING_SOURCES.metacritic,
  kind: RATING_KINDS.critic,
  value: 9.4,
  votes: null,
}
const ADDED_FACT = { text: '3d ago', said: 'Added 3 days ago' }

type BadgeForProps = { sort: MediaSort; score?: Rating | null; fact?: SortBadgeFact | null }

const badgeFor = ({ sort, score = METASCORE, fact = null }: BadgeForProps) =>
  sortBadgeOf({ settings: { sort, ratingsSource: RATING_SOURCES.metacritic }, score, fact })

describe('sortBadgeOf', () => {
  it('holds the score while the listing is sorted by rating, either way', () => {
    const badge = { kind: SORT_BADGES.score, score: METASCORE, source: RATING_SOURCES.metacritic }
    expect(badgeFor({ sort: MEDIA_SORTS.ratingHigh })).toEqual(badge)
    expect(badgeFor({ sort: MEDIA_SORTS.ratingLow })).toEqual(badge)
  })

  it('holds the sorted value in words in any other order', () => {
    expect(badgeFor({ sort: MEDIA_SORTS.added, fact: ADDED_FACT })).toEqual({
      kind: SORT_BADGES.words,
      ...ADDED_FACT,
    })
  })

  it('is none for a title with no score, and for an order with no value to show', () => {
    expect(badgeFor({ sort: MEDIA_SORTS.ratingHigh, score: null })).toBeNull()
    expect(badgeFor({ sort: MEDIA_SORTS.title })).toBeNull()
  })
})

describe('scoreOnlyOf', () => {
  it('leaves out a value a card says in words of its own', () => {
    const score = badgeFor({ sort: MEDIA_SORTS.ratingHigh })
    expect(score).not.toBeNull()
    expect<SortBadge | null>(scoreOnlyOf(score)).toBe(score)
    expect(scoreOnlyOf({ kind: SORT_BADGES.words, ...ADDED_FACT })).toBeNull()
    expect(scoreOnlyOf(undefined)).toBeNull()
  })
})

describe('sortBadgeSaidOf', () => {
  it('names the source of a score, and says a value in full', () => {
    const tmdb: Rating = {
      source: RATING_SOURCES.tmdb,
      kind: RATING_KINDS.audience,
      value: 7.9,
      votes: 900,
    }
    const saidOf = (score: Rating) =>
      sortBadgeSaidOf({ kind: SORT_BADGES.score, score, source: RATING_SOURCES.metacritic })
    expect(saidOf(METASCORE)).toBe('Metacritic 94')
    // The one that stood in, though its ring wears the listing's colour.
    expect(saidOf(tmdb)).toBe('TMDB 7.9')
    expect(sortBadgeSaidOf({ kind: SORT_BADGES.words, ...ADDED_FACT })).toBe('Added 3 days ago')
  })
})
