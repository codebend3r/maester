import {
  REQUESTS_COPY,
  REQUESTS_PAGES,
  REQUESTS_STATES,
  type RequestsListPage,
  type RequestsState,
  type ShownStatus,
  type TitleRequest,
  type TitleRequests,
  isLibraryRequest,
  requestFactsOf,
  requestKeyOf,
  requestStandingLabelOf,
  requestsOn,
  requestsStateOf,
  shownStatusOf,
} from '@raven/core'
import { type UseQueryResult, useQuery } from '@tanstack/react-query'
import type { ComponentType, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { TmdbPoster } from '@/components/PosterImage/PosterImage'
import { Loading, SkeletonCards } from '@/components/Skeleton/Skeleton'
import { CARD_PICTURES } from '@/lib/cardPictures'
import { POSTER_SIZES } from '@/lib/posters'
import { requestsQuery, upcomingDetailsQuery } from '@/lib/queries'
import { REQUESTS_WEB_COPY } from '@/pages/ComingSoonPage/copy'
import { requestPathOf } from '@/pages/ComingSoonPage/requestPath'
import styles from '@/pages/ComingSoonPage/RequestsGrid.module.scss'
import cardStyles from '@/pages/ComingSoonPage/UpcomingCard.module.scss'
import { Alert, ALERT_TONES } from '@/components/Alert/Alert'

type RequestCardProps = { request: TitleRequest }

type RequestsViewProps = {
  query: UseQueryResult<TitleRequests>
  page: RequestsListPage
  // The posters, rendered by the tab's own card.
  cards: ReactNode
}

const Reading = () => (
  <Loading label={REQUESTS_COPY.requests.reading}>
    <ul className={styles.grid}>
      <SkeletonCards picture={CARD_PICTURES.poster} count={8} />
    </ul>
  </Loading>
)

const Failed = ({ query }: RequestsViewProps) => (
  <Alert tone={ALERT_TONES.muted}>
    {REQUESTS_COPY.requests.failed}
    {query.error?.message ?? ''}
  </Alert>
)

const Nothing = ({ page }: RequestsViewProps) => (
  <p className={styles.message}>{REQUESTS_COPY.requests.none[page]}</p>
)

// The download's status, which a card colours its note by; null for a request in a library.
const toneOf = (request: TitleRequest): ShownStatus | null =>
  isLibraryRequest(request) ? null : shownStatusOf(request)

/**
 * One request as a poster card: TMDB's poster, read from the title's own
 * details, its name, its kind, the day it comes out and the day it was
 * asked for, then where it stands.
 */
const PosterCard = ({ request }: RequestCardProps) => {
  const { data: details } = useQuery(upcomingDetailsQuery(request))
  const poster = details?.poster ?? null
  const facts = requestFactsOf({ request, released: details?.released ?? null })
  return (
    <li className={cardStyles.card}>
      <Link to={requestPathOf(request)} className={cardStyles.link}>
        <span className={cardStyles.frame}>
          {poster !== null && <TmdbPoster poster={poster} sizes={POSTER_SIZES.grid} />}
        </span>
        <span className={cardStyles.title}>{request.title}</span>
      </Link>
      <span className={cardStyles.facts}>
        {facts.map((fact) => (
          <span key={fact} className={cardStyles.fact}>
            {fact}
          </span>
        ))}
      </span>
      <span className={cardStyles.status} data-status={toneOf(request) ?? undefined}>
        {requestStandingLabelOf(request)}
      </span>
    </li>
  )
}

const Listed = ({ page, cards }: RequestsViewProps) => (
  <ul className={styles.grid} aria-label={REQUESTS_WEB_COPY.lists[page]}>
    {cards}
  </ul>
)

const REQUESTS_VIEWS = {
  [REQUESTS_STATES.reading]: Reading,
  [REQUESTS_STATES.failed]: Failed,
  [REQUESTS_STATES.none]: Nothing,
  [REQUESTS_STATES.listed]: Listed,
} as const satisfies Record<RequestsState, ComponentType<RequestsViewProps>>

// Whether a tab says what is left of today's requests above its posters: only Pending.
const HAS_BUDGET = {
  [REQUESTS_PAGES.pending]: true,
  [REQUESTS_PAGES.added]: false,
} as const satisfies Record<RequestsListPage, boolean>

type RequestsGridProps = { page: RequestsListPage }

// The titles on their way for the caller that a tab holds, newest first, as a grid of posters.
const RequestsGrid = ({ page }: RequestsGridProps) => {
  const query = useQuery(requestsQuery)
  const shown = requestsOn({ page, list: query.data })
  const View = REQUESTS_VIEWS[requestsStateOf({ query, count: shown.length })]
  const cards = shown.map((request) => <PosterCard key={requestKeyOf(request)} request={request} />)
  return (
    <div className={styles.panel}>
      {HAS_BUDGET[page] && query.data && (
        <p className={styles.budget}>{REQUESTS_COPY.request.left(query.data.budget)}</p>
      )}
      <View query={query} page={page} cards={cards} />
    </div>
  )
}

// Requests' Pending tab: the caller's requests and the titles the downloaders hold that are still on their way, each saying where it stands, under how many requests are left today.
export const PendingRequests = () => <RequestsGrid page={REQUESTS_PAGES.pending} />

// Requests' Added tab: the same titles once they are in a library, each opening the title there, or downloaded and moving into one.
export const AddedRequests = () => <RequestsGrid page={REQUESTS_PAGES.added} />
