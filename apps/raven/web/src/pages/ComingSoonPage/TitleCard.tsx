import { type AppPath, REQUESTS_COPY, type ShownStatus } from '@raven/core'
import { Icon } from '@raven/ui'
import { Link } from 'react-router-dom'
import { TmdbPoster } from '@/components/PosterImage/PosterImage'
import { ReleaseDate } from '@/pages/ComingSoonPage/ReleaseDate'
import styles from '@/pages/ComingSoonPage/TitleCard.module.scss'

// What a card colours its standing by besides a download's status: a title a library holds.
export const CARD_TONES = { inLibrary: 'inLibrary' } as const

// Where a card's title stands: how far its download got, or in a library.
export type CardStanding = { label: string; tone: ShownStatus | typeof CARD_TONES.inLibrary }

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
  // What the card says under the day it comes out: its kind, its Metascore, the day it was asked for.
  notes: readonly string[]
  standing: CardStanding | null
  // Whether the poster wears the green check: requested, or held by its downloader.
  isRequested?: boolean
}

/**
 * A title on Requests as a poster card, the same on every tab: its poster and
 * its name, which are one link; the day it comes out on a line of its own;
 * its quieter notes; then where its request stands. The name holds two lines
 * at most, however long, and keeps room for both, so the days under a row of
 * posters line up; the whole name shows when pointed at.
 */
export const TitleCard = ({
  to,
  name,
  poster,
  sizes,
  released,
  isReleaseReading = false,
  notes,
  standing,
  isRequested = false,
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
      <span className={styles.status} data-status={standing.tone}>
        {standing.label}
      </span>
    )}
  </li>
)
