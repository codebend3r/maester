import { type AppPath, type CardStanding, type Rating, REQUESTS_COPY } from '@raven/core'
import { Icon } from '@raven/ui'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { TmdbPoster } from '@/components/PosterImage/PosterImage'
import { RatingStrip } from '@/components/RatingPanel/RatingStrip'
import { ReleaseDate } from '@/pages/ComingSoonPage/ReleaseDate'
import styles from '@/pages/ComingSoonPage/TitleCard.module.scss'

type TitleCardProps = {
  // Where the poster and the name lead.
  to: AppPath
  name: string
  // TMDB's poster path; null while it has none or it is still read.
  poster: string | null
  // The widths the poster is drawn at, for the browser to pick a file by.
  sizes: string
  released: string | null
  isReleaseReading?: boolean
  // Every score it has; none while it is still to come.
  ratings: readonly Rating[]
  // What the card says under those: its kind, the day it was asked for.
  notes: readonly string[]
  standing: CardStanding | null
  // Whether the poster wears the green check: requested, or held by its downloader.
  isRequested?: boolean
  // A button at the card's foot, as a search's Add to cart.
  action?: ReactNode
}

/**
 * A title on Requests as a poster card, the same on every tab: its poster and
 * its name, which are one link; the day it comes out on a line of its own;
 * its scores in one small strip; its quieter notes; then where its request
 * stands. The name holds two lines at most, however long, and keeps room for
 * both, so the days under a row of posters line up; the whole name shows when
 * pointed at.
 */
export const TitleCard = ({
  to,
  name,
  poster,
  sizes,
  released,
  isReleaseReading = false,
  ratings,
  notes,
  standing,
  isRequested = false,
  action,
}: TitleCardProps) => (
  <li className={styles.card}>
    <Link to={to} className={styles.link} title={name}>
      <span className={styles.frame}>
        {poster !== null && <TmdbPoster poster={poster} sizes={sizes} />}
        {isRequested && (
          <span className={styles.marks}>
            <span className={styles.requested}>
              <Icon name="check" size={14} />
              <span className="visually-hidden">{REQUESTS_COPY.request.requested}</span>
            </span>
          </span>
        )}
      </span>
      <span className={styles.title}>{name}</span>
    </Link>
    <ReleaseDate released={released} isReading={isReleaseReading} className={styles.release} />
    {ratings.length > 0 && (
      <div className={styles.ratings}>
        <RatingStrip ratings={ratings} />
      </div>
    )}
    {notes.length > 0 && (
      <span className={styles.facts}>
        {notes.map((note) => (
          <span key={note} className={styles.fact}>
            {note}
          </span>
        ))}
      </span>
    )}
    {standing !== null && (
      <span className={styles.status} data-tone={standing.tone}>
        {standing.label}
      </span>
    )}
    {!!action && <div className={styles.action}>{action}</div>}
  </li>
)
