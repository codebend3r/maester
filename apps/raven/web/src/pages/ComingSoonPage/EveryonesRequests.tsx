import {
  type AccountNames,
  type MemberRequest,
  REQUESTS_COPY,
  REQUESTS_STATES,
  type RequestsState,
  accountNamesOf,
  memberRequesterOf,
  requestKeyOf,
  requestMomentOf,
  requestsStateOf,
  shownStatusOf,
} from '@raven/core'
import { type UseQueryResult, useQuery } from '@tanstack/react-query'
import type { ComponentType } from 'react'
import { Link } from 'react-router-dom'
import { TmdbPoster } from '@/components/PosterImage/PosterImage'
import { Bone, Loading } from '@/components/Skeleton/Skeleton'
import { POSTER_SIZES } from '@/lib/posters'
import { everyonesRequestsQuery, upcomingDetailsQuery } from '@/lib/queries'
import { useAccounts } from '@/lib/useAccounts'
import { REQUESTS_WEB_COPY } from '@/pages/ComingSoonPage/copy'
import styles from '@/pages/ComingSoonPage/EveryonesRequests.module.scss'
import { ReleaseDate } from '@/pages/ComingSoonPage/ReleaseDate'
import { requestPathOf } from '@/pages/ComingSoonPage/requestPath'
import { RequestStatusPill } from '@/pages/ComingSoonPage/RequestStatusPill'
import tableStyles from '@/pages/ComingSoonPage/RequestsTable.module.scss'
import { Alert, ALERT_TONES } from '@/components/Alert/Alert'

const COPY = REQUESTS_COPY.everyone

const COLUMNS = ['title', 'release', 'status', 'requestedBy', 'requested'] as const

type EveryoneViewProps = { query: UseQueryResult<MemberRequest[]>; names: AccountNames }

const Reading = () => (
  <Loading label={COPY.reading}>
    <Bone shape="heading" />
    <Bone shape="heading" />
  </Loading>
)

const Failed = ({ query }: EveryoneViewProps) => (
  <Alert tone={ALERT_TONES.muted}>
    {COPY.failed}
    {query.error?.message ?? ''}
  </Alert>
)

const Nothing = () => <p className={styles.message}>{COPY.none}</p>

type RequestRowProps = { request: MemberRequest; names: AccountNames }

// One request as a row: its small poster, name and kind, the day it comes out, where it stands, whose it was and when they asked.
const RequestRow = ({ request, names }: RequestRowProps) => {
  const { data: details } = useQuery(upcomingDetailsQuery(request))
  const poster = details?.poster ?? null
  return (
    <tr>
      <th scope="row">
        <Link
          to={requestPathOf(request)}
          className={styles.title}
          title={request.title}
          aria-label={request.title}
        >
          <span className={styles.poster}>
            {poster !== null && <TmdbPoster poster={poster} sizes={POSTER_SIZES.list} />}
          </span>
          <span className={styles.name}>{request.title}</span>
          <span className={styles.kind}>{REQUESTS_COPY.kinds[request.type]}</span>
        </Link>
      </th>
      <td>
        <ReleaseDate
          released={details?.released ?? null}
          isReading={details === undefined}
          className={styles.release}
        />
      </td>
      <td>
        <RequestStatusPill status={shownStatusOf(request)} />
      </td>
      <td className={styles.by}>{memberRequesterOf({ request, names })}</td>
      <td className={styles.when}>
        <time dateTime={request.requestedAt}>{requestMomentOf(request.requestedAt)}</time>
      </td>
    </tr>
  )
}

const Listed = ({ query, names }: EveryoneViewProps) => (
  <div className={tableStyles.room}>
    <table className={tableStyles.table} aria-label={REQUESTS_WEB_COPY.everyone.table}>
      <thead>
        <tr>
          {COLUMNS.map((column) => (
            <th key={column} scope="col">
              {REQUESTS_WEB_COPY.everyone.columns[column]}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {(query.data ?? []).map((request) => (
          <RequestRow key={requestKeyOf(request)} request={request} names={names} />
        ))}
      </tbody>
    </table>
  </div>
)

const EVERYONE_VIEWS = {
  [REQUESTS_STATES.reading]: Reading,
  [REQUESTS_STATES.failed]: Failed,
  [REQUESTS_STATES.none]: Nothing,
  [REQUESTS_STATES.listed]: Listed,
} as const satisfies Record<RequestsState, ComponentType<EveryoneViewProps>>

/**
 * Requests' All requests tab, for whoever manages raven: every request
 * any account made and every title still to come the downloaders hold,
 * newest first, as a table of its title beside a small poster, where it
 * stands, whose it was (an account, or Sonarr or Radarr where nobody asked)
 * and when.
 */
export const EveryonesRequests = () => {
  const query = useQuery(everyonesRequestsQuery)
  const names = accountNamesOf(useAccounts())
  const View = EVERYONE_VIEWS[requestsStateOf({ query, count: query.data?.length ?? 0 })]
  return <View query={query} names={names} />
}
