import {
  ACTING_JOBS,
  CREDIT_JOBS,
  type CreditedPerson,
  DIRECTORS_COPY,
  isTitleRequestAsk,
  peopleInJob,
  personWorkPath,
  REQUESTS_COPY,
  type TitleRequestAsk,
  titleNotesOf,
  UPCOMING_TITLE_PARAMS,
  type UpcomingDetails,
  upcomingRatingsOf,
} from '@raven/core'
import { QueryView } from '@raven/ui/headless'
import { useQuery } from '@tanstack/react-query'
import { Fragment, useId } from 'react'
import { Link, useParams } from 'react-router-dom'
import { BackButton } from '@/components/BackButton/BackButton'
import { CastRow } from '@/components/CastRow/CastRow'
import { TmdbPoster } from '@/components/PosterImage/PosterImage'
import { RatingPanel } from '@/components/RatingPanel/RatingPanel'
import { Loading } from '@/components/Skeleton/Skeleton'
import { TmdbImage } from '@/components/TmdbImage/TmdbImage'
import { TmdbCredit } from '@/components/TmdbCredit/TmdbCredit'
import { api } from '@/lib/api'
import { POSTER_SIZES } from '@/lib/posters'
import { upcomingDetailsQuery } from '@/lib/queries'
import { tmdbTitleUrl } from '@/lib/tmdbLinks'
import { APP_PATHS } from '@/lib/appPaths'
import { REQUESTS_WEB_COPY } from '@/pages/ComingSoonPage/copy'
import { ReleaseDate } from '@/pages/ComingSoonPage/ReleaseDate'
import { RequestControl } from '@/pages/ComingSoonPage/RequestControl'
import styles from '@/pages/ComingSoonPage/UpcomingTitlePage.module.scss'
import { Alert, ALERT_TONES } from '@/components/Alert/Alert'

const BACK_TO_REQUESTS = { to: APP_PATHS.comingSoon, label: REQUESTS_COPY.title } as const

const NAME_LIST = new Intl.ListFormat(undefined, { type: 'conjunction' })

type DirectorsProps = { directors: readonly CreditedPerson[] }

// "Directed by A and B", each name a link to that person's page.
const Directors = ({ directors }: DirectorsProps) => {
  const byId = new Map(directors.map((director) => [String(director.personId), director]))
  // Laid out by id, since two directors may share a name; what is no id is the words between them.
  const parts = NAME_LIST.formatToParts(byId.keys())
  return (
    <p className={styles.directors}>
      {DIRECTORS_COPY.lead}{' '}
      {parts.map(({ value }, index) => {
        const director = byId.get(value)
        return (
          // oxlint-disable-next-line react/no-array-index-key -- the parts are a fixed list, and the words between two names repeat
          <Fragment key={index}>
            {!director && value}
            {director && (
              <Link to={personWorkPath(director)} className={styles.director}>
                {director.name}
              </Link>
            )}
          </Fragment>
        )
      })}
    </p>
  )
}

// The backdrop runs the page's width in a box always wider than 16:9, so it is drawn as wide as its box.
const BACKDROP_SIZES = 'auto, 100vw'

// How long a name gets before its heading steps down a size, so it never fills the screen.
const LONG_TITLE = 40

// The heading's classes: a long name's is set smaller.
const headingClassOf = (title: string): string =>
  title.length > LONG_TITLE ? `${styles.heading} ${styles.longHeading}` : styles.heading

type TitleDetailsProps = {
  // The title as the address names it, which is all a request sends.
  ask: TitleRequestAsk
  details: UpcomingDetails
}

// The title's picture, poster, name, the day it comes out, facts, scores, directors, request, summary and cast.
const TitleDetails = ({ ask, details }: TitleDetailsProps) => {
  const headingId = useId()
  const credits = details.credits
  const directors = peopleInJob({ credits, job: CREDIT_JOBS.director })
  const facts = titleNotesOf(details)
  return (
    <>
      <article className={styles.title} aria-labelledby={headingId}>
        {details.backdrop !== null && (
          <TmdbImage
            className={styles.backdrop}
            sources={api.tmdbBackdropSources(details.backdrop)}
            sizes={BACKDROP_SIZES}
          />
        )}
        <span className={styles.poster}>
          {details.poster !== null && (
            <TmdbPoster poster={details.poster} sizes={POSTER_SIZES.upcomingTitle} />
          )}
        </span>
        <div className={styles.details}>
          <h1 id={headingId} className={headingClassOf(details.title)}>
            {details.title}
          </h1>
          {details.tagline !== null && <p className={styles.tagline}>{details.tagline}</p>}
          <ReleaseDate released={details.released} className={styles.release} />
          <ul className={styles.facts}>
            {facts.map((fact) => (
              <li key={fact} className={styles.fact}>
                {fact}
              </li>
            ))}
          </ul>
          <RatingPanel ratings={upcomingRatingsOf(details)} />
          {directors.length > 0 && <Directors directors={directors} />}
          <RequestControl ask={ask} />
          {details.summary !== null && <p className={styles.summary}>{details.summary}</p>}
          <a className={styles.tmdb} href={tmdbTitleUrl(details)} target="_blank" rel="noreferrer">
            {REQUESTS_WEB_COPY.viewOnTmdb}
          </a>
        </div>
      </article>
      <CastRow
        credits={credits.filter((credit) => ACTING_JOBS.has(credit.job))}
        title={REQUESTS_COPY.cast}
      />
    </>
  )
}

type UpcomingTitleProps = { ask: TitleRequestAsk }

const UpcomingTitle = ({ ask }: UpcomingTitleProps) => {
  const details = useQuery(upcomingDetailsQuery(ask))
  return (
    <QueryView
      query={details}
      pending={
        <Loading label={REQUESTS_COPY.loading}>
          <span className={styles.standIn} />
        </Loading>
      }
      renderFailed={(error) => <Alert tone={ALERT_TONES.muted}>{error.message}</Alert>}
    >
      {(data) => <TitleDetails ask={ask} details={data} />}
    </QueryView>
  )
}

/**
 * `/coming-soon/<type>/<tmdbId>`: a movie or show out lately or still to
 * come, as TMDB describes it, with its scores once it is out, and the
 * button that asks for it to be downloaded for everyone, or where that
 * request stands.
 */
export const UpcomingTitlePage = () => {
  const params = useParams()
  const ask = {
    type: params[UPCOMING_TITLE_PARAMS.type],
    tmdbId: params[UPCOMING_TITLE_PARAMS.tmdbId],
  }
  return (
    <section className={styles.page}>
      <BackButton fallback={BACK_TO_REQUESTS} className={styles.back} />
      {isTitleRequestAsk(ask) && <UpcomingTitle key={`${ask.type}-${ask.tmdbId}`} ask={ask} />}
      {!isTitleRequestAsk(ask) && <p className={styles.message}>{REQUESTS_COPY.notFound}</p>}
      <TmdbCredit />
    </section>
  )
}
