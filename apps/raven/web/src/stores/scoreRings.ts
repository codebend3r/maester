import { type LibrarySettings, type RatingSource, SORT_FIELD_NAMES, sortParts } from '@raven/core'
import { useEffect } from 'react'
import { create } from 'zustand'

type ScoreRingsState = {
  // Whose score every poster on screen wears as a ring; null for none.
  source: RatingSource | null
  wear: (source: RatingSource | null) => void
}

/**
 * Whose scores the posters of the listing on screen wear: a library sorted
 * by rating says its source here, so each poster, whichever view draws it,
 * shows why it stands where it does. Every other page leaves it null.
 */
export const useScoreRings = create<ScoreRingsState>()((set) => ({
  source: null,
  wear: (source) => set({ source }),
}))

type WornScoresProps = Pick<LibrarySettings, 'sort' | 'ratingsSource'>

// A listing on screen: sorted by rating its posters wear the library's source, until the listing goes.
export const useWornScores = ({ sort, ratingsSource }: WornScoresProps) => {
  const wear = useScoreRings((state) => state.wear)
  const isByRating = sortParts(sort).field === SORT_FIELD_NAMES.rating
  useEffect(() => {
    wear(isByRating ? ratingsSource : null)
    return () => wear(null)
  }, [wear, isByRating, ratingsSource])
}
