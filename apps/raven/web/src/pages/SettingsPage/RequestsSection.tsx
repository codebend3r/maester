import {
  type DateFormat,
  REQUESTS_COPY,
  REQUESTS_STATES,
  type RequestsState,
  type TitleRequest,
  type TitleRequests,
  formatMomentDay,
  myRequestsOf,
  requestKeyOf,
  requestsLineOf,
  requestsStateOf,
  shownStatusOf,
} from '@raven/core'
import { REQUESTS_COPY as LIST_COPY, SETTING_ROWS, SETTING_SCOPES } from '@raven/ui/headless'
import { type UseQueryResult, useQuery } from '@tanstack/react-query'
import type { ComponentType } from 'react'
import { Link } from 'react-router-dom'
import { RowProblem, RowSaid, WaitingRows } from '@/components/SettingRows/RowNotes'
import { SettingGroup } from '@/components/SettingRows/SettingGroup'
import { RowList, SettingRow } from '@/components/SettingRows/SettingRow'
import { useDateFormat } from '@/lib/accountPreferences'
import { comingSoonTitlePath } from '@/lib/appPaths'
import { requestsQuery } from '@/lib/queries'
import { RequestStatusPill } from '@/pages/ComingSoonPage/RequestStatusPill'

type RequestsViewProps = {
  query: UseQueryResult<TitleRequests>
  mine: readonly TitleRequest[]
  dateFormat: DateFormat
}

const Reading = () => <WaitingRows label={LIST_COPY.reading} />

const Failed = ({ query }: RequestsViewProps) => (
  <RowProblem>
    {LIST_COPY.failed}
    {query.error?.message ?? ''}
  </RowProblem>
)

const Nothing = () => <RowSaid>{LIST_COPY.none}</RowSaid>

const Listed = ({ mine, dateFormat }: RequestsViewProps) => (
  <RowList label={SETTING_ROWS.requests.heading}>
    {mine.map((request) => (
      <li key={requestKeyOf(request)}>
        <SettingRow
          label={<Link to={comingSoonTitlePath(request)}>{request.title}</Link>}
          hint={
            <time dateTime={request.requestedAt}>
              {requestsLineOf([
                REQUESTS_COPY.kinds[request.type],
                formatMomentDay({ value: request.requestedAt, format: dateFormat }),
              ])}
            </time>
          }
        >
          <RequestStatusPill status={shownStatusOf(request)} />
        </SettingRow>
      </li>
    ))}
  </RowList>
)

const REQUESTS_VIEWS = {
  [REQUESTS_STATES.reading]: Reading,
  [REQUESTS_STATES.failed]: Failed,
  [REQUESTS_STATES.none]: Nothing,
  [REQUESTS_STATES.listed]: Listed,
} as const satisfies Record<RequestsState, ComponentType<RequestsViewProps>>

/**
 * Every title the caller asked Requests to download, newest first, with when they asked and
 * where it stands now, read again from Sonarr or Radarr as the list refreshes.
 */
export const RequestsSection = () => {
  const query = useQuery(requestsQuery)
  const dateFormat = useDateFormat()
  const mine = myRequestsOf(query.data)
  const View = REQUESTS_VIEWS[requestsStateOf({ query, count: mine.length })]
  return (
    <SettingGroup
      heading={SETTING_ROWS.requests.heading}
      scope={SETTING_SCOPES.account}
      note={query.data && REQUESTS_COPY.request.left(query.data.budget)}
    >
      <View query={query} mine={mine} dateFormat={dateFormat} />
    </SettingGroup>
  )
}
