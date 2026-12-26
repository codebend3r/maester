import type { QueryStatus } from '@tanstack/react-query'
import type { ComponentType, ReactNode } from 'react'

import { Failed, Loading } from '@/components/StatusViews'
import { QUERY_STATUSES } from '@/queries/queryStatus'

type QueryViewProps = { onRetry: () => void; children: ReactNode }

const Answered = ({ children }: QueryViewProps) => children

const QUERY_VIEWS = {
  [QUERY_STATUSES.pending]: Loading,
  [QUERY_STATUSES.error]: Failed,
  [QUERY_STATUSES.success]: Answered,
} as const satisfies Record<keyof typeof QUERY_STATUSES, ComponentType<QueryViewProps>>

// What a body needs of a query, one that reads a page at a time included.
type QueryAnswer = { status: QueryStatus; refetch: () => Promise<unknown> }

type QueryBodyProps = {
  query: QueryAnswer
  // What the screen shows once the server has answered.
  children: ReactNode
}

// A screen's body by its query: loading, the server's failure with Retry, or the answer.
export const QueryBody = ({ query, children }: QueryBodyProps) => {
  const View = QUERY_VIEWS[query.status]
  return <View onRetry={() => void query.refetch()}>{children}</View>
}
