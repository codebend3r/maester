import { type Rating, inSourceOrder, scoreBarPercent, scoreFigure } from '@raven/core'
import { ratingSaidOf } from '@raven/ui/headless'
import { RATING_PANEL_COPY } from '@/components/RatingPanel/copy'
import styles from '@/components/RatingPanel/RatingStrip.module.scss'
import { SOURCE_COLOUR_CLASSES } from '@/components/SourceColour/sourceColour'

type RatingStripProps = { ratings: readonly Rating[] }

/**
 * Every score a title has, small enough for its card: each its number over
 * a thin bar in its source's colour and the source's short name, in the
 * panel's order. A score is a quarter of the card's width whatever the
 * card, two to a row where a quarter is too narrow to read, and a title
 * with none draws nothing. A screen reader hears each source in full.
 */
export const RatingStrip = ({ ratings }: RatingStripProps) => {
  const scored = inSourceOrder(ratings)
  return (
    scored.length > 0 && (
      <div className={styles.card}>
        <ul className={styles.strip} aria-label={RATING_PANEL_COPY.ratings}>
          {scored.map((rating) => {
            const { short } = RATING_PANEL_COPY.sources[rating.source]
            return (
              <li
                key={rating.source}
                className={`${styles.item} ${SOURCE_COLOUR_CLASSES[rating.source]}`}
              >
                <span className="visually-hidden">{ratingSaidOf(rating)}</span>
                <span className={styles.value} aria-hidden="true">
                  {scoreFigure(rating)}
                </span>
                <span className={styles.track} aria-hidden="true">
                  <span className={styles.fill} style={{ width: `${scoreBarPercent(rating)}%` }} />
                </span>
                <span className={styles.name} aria-hidden="true">
                  {short}
                </span>
              </li>
            )
          })}
        </ul>
      </div>
    )
  )
}
