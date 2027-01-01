import type { QueryStatus } from '@tanstack/react-query'
import type { ComponentType, ReactNode } from 'react'

import { ActionRow, LineRow } from '@/components/settings/rows'
import { VEGA_COPY } from '@/copy'
import { QUERY_STATUSES } from '@/queries/queryStatus'
import { failureWordsOf } from '@/settings/failure'

type RowsViewProps = { reading: string; error: unknown; onRetry: () => void; children: ReactNode }

const ReadingRow = ({ reading }: RowsViewProps) => <LineRow text={reading} />

const FailedRow = ({ error, onRetry }: RowsViewProps) => (
  <ActionRow button={VEGA_COPY.retry} label={failureWordsOf(error)} onPress={onRetry} />
)

const AnsweredRows = ({ children }: RowsViewProps) => children

const ROWS_VIEWS = {
  [QUERY_STATUSES.pending]: ReadingRow,
  [QUERY_STATUSES.error]: FailedRow,
  [QUERY_STATUSES.success]: AnsweredRows,
} as const satisfies Record<keyof typeof QUERY_STATUSES, ComponentType<RowsViewProps>>

// What a card needs of a query.
type RowsAnswer = { status: QueryStatus; error: unknown; refetch: () => Promise<unknown> }

type QueryRowsProps = {
  query: RowsAnswer
  // What the card says while it is read.
  reading?: string
  children: ReactNode
}

// A card's rows by its query: one line while it is read, the failure with Try again, or the rows.
export const QueryRows = ({
  query,
  reading = VEGA_COPY.settings.reading,
  children,
}: QueryRowsProps) => {
  const Rows = ROWS_VIEWS[query.status]
  return (
    <Rows error={query.error} onRetry={() => void query.refetch()} reading={reading}>
      {children}
    </Rows>
  )
}
