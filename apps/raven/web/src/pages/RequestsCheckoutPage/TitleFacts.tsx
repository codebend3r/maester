import { type CartTitle, REQUESTS_COPY } from '@raven/core'
import { classNames } from '@raven/ui'
import { TmdbPoster } from '@/components/PosterImage/PosterImage'
import styles from '@/pages/RequestsCheckoutPage/TitleFacts.module.scss'

// How wide a cart row's poster shows: a small thumbnail beside its name.
const THUMB_SIZES = '3.5rem'

type TitleFactsProps = {
  title: CartTitle
  // Where the row places it.
  className: string
}

// A title no library holds, as a row shows it: a small poster, its name, then its year and kind.
export const TitleFacts = ({ title, className }: TitleFactsProps) => {
  const kind = REQUESTS_COPY.upcomingKinds[title.kind]
  const details = title.released === null ? kind : `${title.released.slice(0, 4)} · ${kind}`
  return (
    <span className={classNames([styles.facts, className])}>
      <span className={styles.poster}>
        {title.poster !== null && <TmdbPoster poster={title.poster} sizes={THUMB_SIZES} />}
      </span>
      <span className={styles.name}>{title.title}</span>
      <span className={styles.details}>{details}</span>
    </span>
  )
}
