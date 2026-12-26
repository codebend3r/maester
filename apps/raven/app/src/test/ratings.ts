import { RATING_KINDS, RATING_SOURCES, type Rating } from '@raven/core'

// All four scores of a title that is out, out of the order they are drawn in.
export const COPPER_RATINGS: Rating[] = [
  { source: RATING_SOURCES.tmdb, kind: RATING_KINDS.audience, value: 7.6, votes: 900 },
  { source: RATING_SOURCES.letterboxd, kind: RATING_KINDS.audience, value: 8.2, votes: null },
  { source: RATING_SOURCES.metacritic, kind: RATING_KINDS.critic, value: 8.1, votes: null },
  { source: RATING_SOURCES.imdb, kind: RATING_KINDS.audience, value: 7.8, votes: 1200 },
]
