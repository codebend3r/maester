import {
  type LibrarySettings,
  type Rating,
  type RatingSource,
  type SortBadgeFact,
  SORT_FIELD_NAMES,
  scoreFigure,
  sortParts,
} from '@raven/core'
import { RATING_SOURCE_LABELS } from '@raven/ui/headless'

// What a sort badge holds: a score, drawn as a ring, or a value in words, drawn as a pill.
export const SORT_BADGES = { score: 'score', words: 'words' } as const
export type SortBadgeKind = (typeof SORT_BADGES)[keyof typeof SORT_BADGES]

/**
 * A score's badge. `source` is the one the listing is rated by, whose colour every ring in it
 * wears, a score TMDB stood in for included, as the web's rings do.
 */
type ScoreBadge = {
  kind: typeof SORT_BADGES.score
  score: Rating
  source: RatingSource
}

// A value's badge: core's words for it.
type WordsBadge = SortBadgeFact & { kind: typeof SORT_BADGES.words }

// Each kind's badge, by its kind, so what draws one is picked by the same key.
export type SortBadges = {
  [SORT_BADGES.score]: ScoreBadge
  [SORT_BADGES.words]: WordsBadge
}

// The value a listing is sorted by, as a card wears it on its poster.
export type SortBadge = SortBadges[SortBadgeKind]

type SortBadgeOfProps = {
  settings: Pick<LibrarySettings, 'sort' | 'ratingsSource'>
  score: Rating | null
  fact: SortBadgeFact | null
}

// A title's badge: its score while its listing is sorted by rating, else its sorted value in words; null for an order with none to show, or a title that lacks it.
export const sortBadgeOf = ({ settings, score, fact }: SortBadgeOfProps): SortBadge | null => {
  if (sortParts(settings.sort).field === SORT_FIELD_NAMES.rating) {
    return score && { kind: SORT_BADGES.score, score, source: settings.ratingsSource }
  }
  return fact && { kind: SORT_BADGES.words, ...fact }
}

// The score a badge holds, for a card whose own words already say any other value; null for none.
export const scoreOnlyOf = (badge: SortBadge | null | undefined): ScoreBadge | null =>
  badge?.kind === SORT_BADGES.score ? badge : null

// What a screen reader says of a badge: "Metacritic 94", "Added 3 days ago".
export const sortBadgeSaidOf = (badge: SortBadge): string =>
  badge.kind === SORT_BADGES.score
    ? `${RATING_SOURCE_LABELS[badge.score.source]} ${scoreFigure(badge.score)}`
    : badge.said
