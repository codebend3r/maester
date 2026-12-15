import { isOpaqueId } from '@raven/core'
import { KeyedView, type ViewOf, type ViewsOf } from '@raven/ui/headless'
import { Fragment, type ReactNode } from 'react'
import { PlayerMessage } from '@/player/PlayerMessage'

// Whether the address names a download by an id the host could have given, or not.
const ROUTE_KINDS = { named: 'named', invalid: 'invalid' } as const

type NamedDownloadProps = { id: string; render: (id: string) => ReactNode }

/**
 * Keyed by the id, so another download remounts its player and the old one's unmount saves its
 * position first.
 */
const NamedDownload = ({ id, render }: NamedDownloadProps) => (
  <Fragment key={id}>{render(id)}</Fragment>
)

type RouteViewProps = {
  [ROUTE_KINDS.named]: NamedDownloadProps
  [ROUTE_KINDS.invalid]: Parameters<typeof PlayerMessage>[0]
}

const ROUTE_VIEWS = {
  [ROUTE_KINDS.named]: NamedDownload,
  [ROUTE_KINDS.invalid]: PlayerMessage,
} as const satisfies ViewsOf<RouteViewProps>

type DownloadPlayRouteProps = {
  // The address's id for the download: a file main granted, or one the browser keeps.
  id: string | undefined
  // What the page says of an id that is no id, and where its Back leads with nothing behind.
  refusal: string
  fallback: string
  // The download's own page, once the id is one.
  children: (id: string) => ReactNode
}

const routeViewOf = ({
  id,
  refusal,
  fallback,
  children,
}: DownloadPlayRouteProps): ViewOf<RouteViewProps> =>
  isOpaqueId(id)
    ? { key: ROUTE_KINDS.named, props: { id, render: children } }
    : { key: ROUTE_KINDS.invalid, props: { message: refusal, fallback } }

// A download playing, by the id in its address, for whichever host keeps the downloads.
export const DownloadPlayRoute = (props: DownloadPlayRouteProps) => (
  <KeyedView<RouteViewProps> views={ROUTE_VIEWS} view={routeViewOf(props)} />
)
