import { routeIdOf } from '@raven/core'
import { KeyedView, type ViewOf, type ViewsOf } from '@raven/ui/headless'
import { WREN_ROUTE_PARAMS } from '@raven/wren'
import {
  DETAIL_PAGE_KINDS,
  type DetailCopy,
  type DetailPage,
  useDetailPage,
} from '@raven/wren-data'
import type { QueryKey, UseQueryOptions } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import type { ComponentType, ReactNode } from 'react'

import { type WrenSession, useWren } from '@/useWren'

// What a stand-in for a page says: that it is opening, missing from the server, or not read.
export type DetailStandInProps = { text: string }

// The two stand-ins an app draws a page with while it has nothing of its own to show.
export type DetailViews = {
  // The page while it is read, its words said aloud.
  loading: ComponentType<DetailStandInProps>
  // The page missing from the server or not read: its words.
  notice: ComponentType<DetailStandInProps>
}

type DetailReadyProps = {
  // The page itself, drawn once it is read.
  render: () => ReactNode
}

function DetailReady({ render }: DetailReadyProps) {
  return render()
}

type DetailViewsProps = {
  [DETAIL_PAGE_KINDS.loading]: DetailStandInProps
  [DETAIL_PAGE_KINDS.notice]: DetailStandInProps
  [DETAIL_PAGE_KINDS.ready]: DetailReadyProps
}

// What a detail page is handed: the session it reads through, and the thing it shows.
type DetailPageProps<T> = { session: WrenSession; details: T }

type DetailRouteProps<T, Key extends QueryKey> = {
  // The page itself, drawn once the thing it shows is read.
  Page: ComponentType<DetailPageProps<T>>
  copy: DetailCopy
  // The session's query for the thing the address names by `id`, which is null when it names none.
  queryOf: (
    queries: WrenSession['queries'],
  ) => (id: number | null) => UseQueryOptions<T, Error, T, Key>
}

type DetailViewOfProps<T> = {
  page: DetailPage<T>
  Page: ComponentType<DetailPageProps<T>>
  session: WrenSession
}

const detailViewOf = <T,>({
  page,
  Page,
  session,
}: DetailViewOfProps<T>): ViewOf<DetailViewsProps> => {
  if (page.kind !== DETAIL_PAGE_KINDS.ready) return { key: page.kind, props: { text: page.text } }
  const { details } = page
  return {
    key: DETAIL_PAGE_KINDS.ready,
    props: { render: () => <Page details={details} session={session} /> },
  }
}

type SessionDetailProps<T, Key extends QueryKey> = DetailRouteProps<T, Key> & {
  session: WrenSession
  views: DetailViews
}

function SessionDetail<T, Key extends QueryKey>({
  Page,
  copy,
  queryOf,
  views,
  session,
}: SessionDetailProps<T, Key>) {
  const id = routeIdOf(useLocalSearchParams()[WREN_ROUTE_PARAMS.id])
  const page = useDetailPage({ id, query: queryOf(session.queries)(id), copy })
  const keyedViews = {
    [DETAIL_PAGE_KINDS.loading]: views.loading,
    [DETAIL_PAGE_KINDS.notice]: views.notice,
    [DETAIL_PAGE_KINDS.ready]: DetailReady,
  } as const satisfies ViewsOf<DetailViewsProps>
  return (
    <KeyedView<DetailViewsProps> view={detailViewOf({ page, Page, session })} views={keyedViews} />
  )
}

type DetailRouteWithProps = {
  // The app's own stand-ins, drawn while the page is opening, missing or not read.
  views: DetailViews
}

/**
 * An app's `DetailRoute`, every Wren's on React Native, in the app's own stand-ins: a page
 * reading one thing from its address once a server is active, drawn when it is read, else the
 * stand-in saying that it is opening, missing from the server, or could not be read.
 */
export const detailRouteWith = ({ views }: DetailRouteWithProps) =>
  function DetailRoute<T, Key extends QueryKey>(props: DetailRouteProps<T, Key>) {
    const session = useWren()
    return session !== null && <SessionDetail {...props} session={session} views={views} />
  }
