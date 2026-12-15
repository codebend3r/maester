import { ROUTE_STATES, type RoutePending, type RouteQuery } from '@raven/core'
import type { ViewOf, ViewsOf } from '@raven/ui/headless'
import type { ComponentType } from 'react'

import { ItemNotice, Loading } from '@/layouts'
import type { ItemNoticeProps } from '@/layouts/itemKit'
import type { LoadingProps } from '@/layouts/loadingKit'

// What a page reading one thing from its address shows: why it cannot, the loading mark while it is read, or the thing.
export const ROUTE_VIEW_KEYS = { notice: 'notice', loading: 'loading', ready: 'ready' } as const

export type RouteViewProps<Ready extends object> = {
  [ROUTE_VIEW_KEYS.notice]: ItemNoticeProps
  [ROUTE_VIEW_KEYS.loading]: LoadingProps
  [ROUTE_VIEW_KEYS.ready]: Ready
}

// The views a route page picks among, its own `ready` beside the notice and the loading mark every one shares.
export const routeViewsOf = <Ready extends object>(
  ready: ComponentType<Ready>,
): ViewsOf<RouteViewProps<Ready>> => ({
  [ROUTE_VIEW_KEYS.notice]: ItemNotice,
  [ROUTE_VIEW_KEYS.loading]: Loading,
  [ROUTE_VIEW_KEYS.ready]: ready,
})

// The page's words for a thing the server does not hold, and for the loading mark.
type RouteCopy = { missing: string; opening: string }

type QueryViewOfProps<Data, Ready extends object> = {
  page: RouteQuery<Data>
  copy: RouteCopy
  onBack: () => void
  // The ready view's props, from what was read.
  ready: (data: Data) => Ready
}

/**
 * The view a page reading one thing shows for where its read stands: the missing words or the
 * error's as a notice, the loading mark while it is read, and the ready view once it is.
 */
export const queryViewOf = <Data, Ready extends object>({
  page,
  copy,
  onBack,
  ready,
}: QueryViewOfProps<Data, Ready>): ViewOf<RouteViewProps<Ready>> => {
  switch (page.state) {
    case ROUTE_STATES.missing:
      return { key: ROUTE_VIEW_KEYS.notice, props: { notice: copy.missing, onBack } }
    case ROUTE_STATES.error:
      return { key: ROUTE_VIEW_KEYS.notice, props: { notice: page.message, onBack } }
    case ROUTE_STATES.loading:
      return { key: ROUTE_VIEW_KEYS.loading, props: { label: copy.opening, onBack } }
    case ROUTE_STATES.ready:
      return { key: ROUTE_VIEW_KEYS.ready, props: ready(page.data) }
    default: {
      const unknown: never = page
      return unknown
    }
  }
}

// A page read whose pictures cannot be asked for yet stands as one still on its way.
const WAITING = { state: ROUTE_STATES.loading } as const satisfies RoutePending

type ReadyOfProps<Data, Shown> = { data: Data; pictures: Shown }

type RouteViewOfProps<Data, Shown, Ready extends object> = Omit<
  QueryViewOfProps<Data, Ready>,
  'ready'
> & {
  // How the page's pictures are asked for; null until the server's cookies are read.
  pictures: Shown | null
  // The ready view's props, from what was read and the pictures.
  ready: (props: ReadyOfProps<Data, Shown>) => Ready
}

/**
 * `queryViewOf` for a page with pictures: the loading mark stays until the pictures can be
 * asked for too, since they wait for the server's cookies so none is asked for twice.
 */
export const routeViewOf = <Data, Shown, Ready extends object>({
  page,
  pictures,
  copy,
  onBack,
  ready,
}: RouteViewOfProps<Data, Shown, Ready>): ViewOf<RouteViewProps<Ready>> => {
  if (page.state !== ROUTE_STATES.ready) {
    return queryViewOf<never, Ready>({ page, copy, onBack, ready: (data) => data })
  }
  if (pictures === null) {
    return queryViewOf<never, Ready>({ page: WAITING, copy, onBack, ready: (data) => data })
  }
  return queryViewOf({ page, copy, onBack, ready: (data) => ready({ data, pictures }) })
}
