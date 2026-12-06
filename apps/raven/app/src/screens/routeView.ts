import { ROUTE_STATES, type RouteQuery } from '@raven/core'
import type { ViewOf, ViewsOf } from '@raven/ui/headless'
import type { ComponentType } from 'react'

import { ItemNotice, Loading } from '@/layouts'
import type { ItemNoticeProps } from '@/layouts/itemKit'
import type { LoadingProps } from '@/layouts/loadingKit'

// What a page reading one thing from its address shows: why it cannot, the loading mark while it is read, or the thing.
const ROUTE_VIEW_KEYS = { notice: 'notice', loading: 'loading', ready: 'ready' } as const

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

type ReadyOfProps<Data, Shown> = { data: Data; pictures: Shown }

type RouteViewOfProps<Data, Shown, Ready extends object> = {
  page: RouteQuery<Data>
  // How the page's pictures are asked for; null until the server's cookies are read.
  pictures: Shown | null
  copy: RouteCopy
  onBack: () => void
  // The ready view's props, from what was read and the pictures.
  ready: (props: ReadyOfProps<Data, Shown>) => Ready
}

/**
 * The view a route page shows for where its read stands: the missing words or the error's as a
 * notice, the loading mark while it is read, and the ready view once it is and the pictures can
 * be asked for, since they wait for the server's cookies so none is asked for twice.
 */
export const routeViewOf = <Data, Shown, Ready extends object>({
  page,
  pictures,
  copy,
  onBack,
  ready,
}: RouteViewOfProps<Data, Shown, Ready>): ViewOf<RouteViewProps<Ready>> => {
  switch (page.state) {
    case ROUTE_STATES.missing:
      return { key: ROUTE_VIEW_KEYS.notice, props: { notice: copy.missing, onBack } }
    case ROUTE_STATES.error:
      return { key: ROUTE_VIEW_KEYS.notice, props: { notice: page.message, onBack } }
    case ROUTE_STATES.loading:
      return { key: ROUTE_VIEW_KEYS.loading, props: { label: copy.opening, onBack } }
    case ROUTE_STATES.ready:
      if (pictures === null) {
        return { key: ROUTE_VIEW_KEYS.loading, props: { label: copy.opening, onBack } }
      }
      return { key: ROUTE_VIEW_KEYS.ready, props: ready({ data: page.data, pictures }) }
    default: {
      const unknown: never = page
      return unknown
    }
  }
}
