import { type Rating, pickScore, scoreBarPercent, scoreFigure } from '@raven/core'
import { classNames } from '@raven/ui'
import { SCORE_RING_COPY } from '@/components/ScoreRing/copy'
import styles from '@/components/ScoreRing/ScoreRing.module.scss'
import { SOURCE_COLOUR_CLASSES } from '@/components/SourceColour/sourceColour'
import { useScoreRings } from '@/stores/scoreRings'

// A poster's ring, or a list row's small poster's.
export const SCORE_RING_SIZES = { large: 'large', small: 'small' } as const

type ScoreRingSize = (typeof SCORE_RING_SIZES)[keyof typeof SCORE_RING_SIZES]

// The band filled as far round as the score goes in its source's colour, the rest of it faint.
const arcOf = (score: Rating): string =>
  `conic-gradient(var(--source-colour) ${scoreBarPercent(score)}%, var(--color-on-picture-hairline) 0)`

type ScoreRingProps = { ratings: readonly Rating[]; size?: ScoreRingSize }

/**
 * A title's score in the foot corner of its poster, a ring filled as far as
 * the score goes, while the listing on screen is sorted by rating
 * (`useScoreRings`); nothing on any other page. Every ring wears the colour of
 * the source the listing is rated by, the dot beside Rated by, a score TMDB
 * stood in for included, so the rings of one listing are one colour. The corner is the one the
 * checkbox, the marks and the resume line leave free. Its poster's frame is
 * `position: relative`, since the ring sits over the picture.
 */
export const ScoreRing = ({ ratings, size = SCORE_RING_SIZES.large }: ScoreRingProps) => {
  const source = useScoreRings((state) => state.source)
  const score = source && pickScore({ ratings, source })
  const figure = score && scoreFigure(score)
  return (
    source &&
    score && (
      <span
        className={classNames([
          styles.ring,
          SOURCE_COLOUR_CLASSES[source],
          size === SCORE_RING_SIZES.small && styles.small,
        ])}
      >
        <span className={styles.arc} style={{ background: arcOf(score) }} aria-hidden="true" />
        <span className="visually-hidden">
          {SCORE_RING_COPY.label({ source: score.source, score: figure ?? '' })}
        </span>
        <span className={styles.figure} aria-hidden="true">
          {figure}
        </span>
      </span>
    )
  )
}
