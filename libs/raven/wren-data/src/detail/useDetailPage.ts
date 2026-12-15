import { ROUTE_STATES, type RoutePending, routeState } from '@raven/core'
import { detailNoticeOf } from '@raven/wren'
import { type QueryKey, type UseQueryOptions, useQuery } from '@tanstack/react-query'

// Where a page reading one thing stands: opening, saying why it has nothing, or ready.
export const DETAIL_PAGE_KINDS = { loading: 'loading', notice: 'notice', ready: 'ready' } as const

export type DetailPage<T> =
  // The page while it is read, its words said aloud.
  | { kind: typeof DETAIL_PAGE_KINDS.loading; text: string }
  // The page missing from the server or not read: its words.
  | { kind: typeof DETAIL_PAGE_KINDS.notice; text: string }
  | { kind: typeof DETAIL_PAGE_KINDS.ready; details: T }

// Which stand-in a page shows by where it stands: the loading mark while it is read, else its words.
const PENDING_KINDS = {
  [ROUTE_STATES.loading]: DETAIL_PAGE_KINDS.loading,
  [ROUTE_STATES.missing]: DETAIL_PAGE_KINDS.notice,
  [ROUTE_STATES.error]: DETAIL_PAGE_KINDS.notice,
} as const satisfies Record<RoutePending['state'], DetailPage<never>['kind']>

// What a page says while it has nothing of its own to show.
export type DetailCopy = Parameters<typeof detailNoticeOf>[0]['copy']

type UseDetailPageProps<T, Key extends QueryKey> = {
  // The id the address names, null when it names none.
  id: number | null
  // The query for the thing `id` names.
  query: UseQueryOptions<T, Error, T, Key>
  copy: DetailCopy
}

/**
 * A page reading one thing from its address, the same on every Wren: the thing once it is read,
 * else what it says while it is opening, missing from the server, or could not be read.
 */
export const useDetailPage = <T, Key extends QueryKey>({
  id,
  query,
  copy,
}: UseDetailPageProps<T, Key>): DetailPage<T> => {
  const page = routeState({ id, query: useQuery(query) })
  if (page.state === ROUTE_STATES.ready)
    return { kind: DETAIL_PAGE_KINDS.ready, details: page.data }
  const kind = PENDING_KINDS[page.state]
  return { kind, text: detailNoticeOf({ page, copy }) }
}
