import { RATING_SOURCES, type RatingSource } from '@raven/core'
import styles from '@/components/SourceColour/SourceColour.module.scss'

// The class that gives each rating source its colour, the same wherever a score is drawn.
export const SOURCE_COLOUR_CLASSES = {
  [RATING_SOURCES.tmdb]: styles.tmdb,
  [RATING_SOURCES.imdb]: styles.imdb,
  [RATING_SOURCES.letterboxd]: styles.letterboxd,
  [RATING_SOURCES.metacritic]: styles.metacritic,
} as const satisfies Record<RatingSource, string | undefined>
