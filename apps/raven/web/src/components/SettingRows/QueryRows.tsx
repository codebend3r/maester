import type { UseQueryResult } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { RowProblem, WaitingRows } from '@/components/SettingRows/RowNotes'
import { SETTING_ROWS_COPY } from '@/components/SettingRows/copy'

type RowsOf<T> = (data: T) => ReactNode

type QueryRowsProps<T> = {
  query: UseQueryResult<T>
  // What a screen reader hears while it is read.
  label?: string
  // How many rows stand in while it is read.
  count?: number
  children: RowsOf<T>
}

// Rows of what a query reads: their place while it is on its way, why it could not be, and the rows.
export const QueryRows = <T,>({
  query,
  label = SETTING_ROWS_COPY.reading,
  count,
  children,
}: QueryRowsProps<T>) => (
  <>
    {query.isPending && <WaitingRows label={label} count={count} />}
    {query.isError && <RowProblem>{query.error.message}</RowProblem>}
    {query.data !== undefined && children(query.data)}
  </>
)
