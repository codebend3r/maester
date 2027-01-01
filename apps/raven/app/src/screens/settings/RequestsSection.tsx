import {
  REQUESTS_COPY,
  REQUESTS_STATES,
  type RequestsState,
  type TitleRequest,
  type TitleRequests,
  formatMomentDay,
  myRequestCountOf,
  myRequestsOf,
  requestKeyOf,
  requestsLineOf,
  requestsStateOf,
  shownStatusOf,
} from '@raven/core'
import { REQUESTS_COPY as LIST_COPY, SETTING_ROWS, SETTING_SCOPES } from '@raven/ui/headless'
import { type UseQueryResult, useQuery } from '@tanstack/react-query'
import { useRouter } from 'expo-router'
import type { ComponentType } from 'react'

import { SettingsGroup, SettingsLink, SettingsNotice } from '@/layouts'
import { useDateFormat } from '@/queries/accountPreferences'
import { ROUTE_TARGETS, hrefOf } from '@/routes'
import { type SessionProps, forSession } from '@/screens/settings/sectionViews'

type RequestsViewProps = {
  query: UseQueryResult<TitleRequests>
  mine: readonly TitleRequest[]
}

const Reading = () => <SettingsNotice text={LIST_COPY.reading} />

const Failed = ({ query }: RequestsViewProps) => (
  <SettingsNotice isAlert text={`${LIST_COPY.failed}${query.error?.message ?? ''}`} />
)

const Nothing = () => <SettingsNotice text={LIST_COPY.none} />

// Each request, newest first as the server lists them: what it is, when it was asked for and where it stands. Pressed, it opens the title's page.
const Listed = ({ mine }: RequestsViewProps) => {
  const router = useRouter()
  const dateFormat = useDateFormat()
  return mine.map((request) => (
    <SettingsLink
      key={requestKeyOf(request)}
      hint={requestsLineOf([
        REQUESTS_COPY.kinds[request.type],
        formatMomentDay({ value: request.requestedAt, format: dateFormat }),
      ])}
      label={request.title}
      onPress={() => router.push(hrefOf({ kind: ROUTE_TARGETS.upcoming, title: request }))}
      value={REQUESTS_COPY.statuses[shownStatusOf(request)].label}
    />
  ))
}

const REQUESTS_VIEWS = {
  [REQUESTS_STATES.reading]: Reading,
  [REQUESTS_STATES.failed]: Failed,
  [REQUESTS_STATES.none]: Nothing,
  [REQUESTS_STATES.listed]: Listed,
} as const satisfies Record<RequestsState, ComponentType<RequestsViewProps>>

// Every title the caller asked Requests to download, with what they may still ask for under it.
export const RequestsSection = forSession(({ session }: SessionProps) => {
  const query = useQuery(session.queries.requestsQuery)
  const mine = myRequestsOf(query.data)
  const View = REQUESTS_VIEWS[requestsStateOf({ query, count: mine.length })]
  return (
    <SettingsGroup
      heading={SETTING_ROWS.requests.heading}
      note={query.data === undefined ? null : REQUESTS_COPY.request.left(query.data.budget)}
      scope={SETTING_SCOPES.account}
    >
      <View mine={mine} query={query} />
    </SettingsGroup>
  )
})

export const RequestsValue = forSession(({ session }: SessionProps) => {
  const { data } = useQuery(session.queries.requestsQuery)
  return myRequestCountOf(data)
})
