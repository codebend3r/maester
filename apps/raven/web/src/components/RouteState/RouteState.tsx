import { ROUTE_STATES, type RouteQuery } from '@raven/core'
import type { ReactNode } from 'react'
import { Icon } from '@raven/ui'
import { KeyedView, type ViewOf, type ViewsOf } from '@raven/ui/headless'
import { BackButton } from '@/components/BackButton/BackButton'
import { ROUTE_STATE_COPY } from '@/components/RouteState/copy'
import { Loading } from '@/components/Skeleton/Skeleton'
import { NotFoundPage } from '@/pages/NotFoundPage/NotFoundPage'
import styles from '@/components/RouteState/RouteState.module.scss'
import { Alert } from '@/components/Alert/Alert'

type RouteFailedProps = { message: string }

const RouteFailed = ({ message }: RouteFailedProps) => (
  <div className={styles.failed}>
    <BackButton fallback={null} />
    <Alert className={styles.message}>
      <Icon name="alert" />
      <span className={styles.reason}>{message}</span>
    </Alert>
  </div>
)

type RouteLoadingProps = { noun: string; shape: ReactNode }

const RouteLoading = ({ noun, shape }: RouteLoadingProps) => (
  <Loading label={ROUTE_STATE_COPY.opening(noun)}>{shape}</Loading>
)

type RouteReadyProps = { render: () => ReactNode }

const RouteReady = ({ render }: RouteReadyProps) => render()

type RouteViewsProps = {
  [ROUTE_STATES.missing]: Record<never, never>
  [ROUTE_STATES.error]: RouteFailedProps
  [ROUTE_STATES.loading]: RouteLoadingProps
  [ROUTE_STATES.ready]: RouteReadyProps
}

const ROUTE_VIEWS = {
  [ROUTE_STATES.missing]: NotFoundPage,
  [ROUTE_STATES.error]: RouteFailed,
  [ROUTE_STATES.loading]: RouteLoading,
  [ROUTE_STATES.ready]: RouteReady,
} as const satisfies ViewsOf<RouteViewsProps>

type RouteViewProps<T> = RouteLoadingProps & {
  page: RouteQuery<T>
  // The page once what its address names is read.
  children: (data: T) => ReactNode
}

const routeViewOf = <T,>({
  page,
  noun,
  shape,
  children,
}: RouteViewProps<T>): ViewOf<RouteViewsProps> => {
  switch (page.state) {
    case ROUTE_STATES.missing:
      return { key: ROUTE_STATES.missing, props: {} }
    case ROUTE_STATES.error:
      return { key: ROUTE_STATES.error, props: { message: page.message } }
    case ROUTE_STATES.loading:
      return { key: ROUTE_STATES.loading, props: { noun, shape } }
    case ROUTE_STATES.ready: {
      const { data } = page
      return { key: ROUTE_STATES.ready, props: { render: () => children(data) } }
    }
    default: {
      const unreachable: never = page
      return unreachable
    }
  }
}

/**
 * A page that reads one thing from its address: the thing missing, failing
 * or on its way, else the page `children` makes of it. On its way, `shape`
 * stands in for the page in grey; a failure is a panel with the reason in
 * it, under the way back.
 */
export const RouteView = <T,>(props: RouteViewProps<T>) => (
  <KeyedView<RouteViewsProps> views={ROUTE_VIEWS} view={routeViewOf(props)} />
)
