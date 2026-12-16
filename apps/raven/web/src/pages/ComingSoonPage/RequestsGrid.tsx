import {
  RELEASE_STATES,
  REQUESTS_COPY,
  REQUESTS_PAGES,
  REQUESTS_STATES,
  type RequestsListPage,
  type RequestsState,
  type TitleRequest,
  type TitleRequests,
  isLibraryRequest,
  requestKeyOf,
  requestNotesOf,
  requestStandingLabelOf,
  requestsOn,
  requestsStateOf,
  shownStatusOf,
} from '@raven/core'
import { type UseQueryResult, useQuery } from '@tanstack/react-query'
import type { ComponentType, ReactNode } from 'react'
import { Loading, SkeletonCards } from '@/components/Skeleton/Skeleton'
import { CARD_PICTURES } from '@/lib/cardPictures'
import { POSTER_SIZES } from '@/lib/posters'
import { requestsQuery, upcomingDetailsQuery } from '@/lib/queries'
import { REQUESTS_WEB_COPY } from '@/pages/ComingSoonPage/copy'
import { ReleaseLabel } from '@/pages/ComingSoonPage/ReleaseDate'
import { requestPathOf } from '@/pages/ComingSoonPage/requestPath'
import styles from '@/pages/ComingSoonPage/RequestsGrid.module.scss'
import { CARD_TONES, type CardStanding, TitleCard } from '@/pages/ComingSoonPage/TitleCard'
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

// Where a request stands on its card: in a library, or how far its download got.
const standingOf = (request: TitleRequest): CardStanding => ({
  label: requestStandingLabelOf(request),
  tone: isLibraryRequest(request) ? CARD_TONES.inLibrary : shownStatusOf(request),
})

/**
 * One request as a poster card: TMDB's poster and the day it comes out, both
 * read from the title's own details, its name, its kind and the day it was
 * asked for, then where it stands.
 */
const PosterCard = ({ request }: RequestCardProps) => {
  const { data: details } = useQuery(upcomingDetailsQuery(request))
  return (
    <TitleCard
      to={requestPathOf(request)}
      name={request.title}
      poster={details?.poster ?? null}
      sizes={POSTER_SIZES.grid}
      released={details?.released ?? null}
      isReleaseReading={details === undefined}
      notes={requestNotesOf(request)}
      standing={standingOf(request)}
    />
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

// The words before a day, in the order the legend explains them.
const LEGEND = [RELEASE_STATES.coming, RELEASE_STATES.out] as const

type RequestsGridProps = { page: RequestsListPage }

// The titles on their way for the caller that a tab holds, newest first, as a grid of posters.
const RequestsGrid = ({ page }: RequestsGridProps) => {
  const query = useQuery(requestsQuery)
  const shown = requestsOn({ page, list: query.data })
  const View = REQUESTS_VIEWS[requestsStateOf({ query, count: shown.length })]
  const cards = shown.map((request) => <PosterCard key={requestKeyOf(request)} request={request} />)
  return (
    <div className={styles.panel}>
      <div className={styles.top}>
        {HAS_BUDGET[page] && query.data && (
          <p className={styles.budget}>{REQUESTS_COPY.request.left(query.data.budget)}</p>
        )}
        {shown.length > 0 && (
          <ul className={styles.legend}>
            {LEGEND.map((state) => (
              <li key={state} className={styles.meaning}>
                <ReleaseLabel state={state} />
                {REQUESTS_WEB_COPY.releaseLegend[state]}
              </li>
            ))}
          </ul>
        )}
      </div>
      <View query={query} page={page} cards={cards} />
    </div>
  )
}

// Requests' Pending tab: the caller's requests and the titles the downloaders hold that are still on their way, each saying where it stands, under how many requests are left today.
export const PendingRequests = () => <RequestsGrid page={REQUESTS_PAGES.pending} />

// Requests' Added tab: the same titles once they are in a library, each opening the title there, or downloaded and moving into one.
export const AddedRequests = () => <RequestsGrid page={REQUESTS_PAGES.added} />
