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
import type { ComponentType, ReactNode } from 'react'
import { useParams } from 'react-router-dom'
import { LoadingMark } from '@/components/LoadingMark/LoadingMark'
import { Notice } from '@/components/Notice/Notice'
import { BackButton } from '@/screens/detail/BackButton'
import { Page } from '@/shell/Page/Page'
import { SIZES } from '@/theme/tokens'
import styles from '@/screens/detail/DetailRoute.module.scss'

type StandInProps = { text: string }

type DetailNoticeProps = StandInProps & {
  // What the page says under the way back: the loading mark, or its words.
  Body: ComponentType<StandInProps>
}

// A page that has nothing to show yet, or will not: what it says, and the way back.
function DetailNotice({ text, Body }: DetailNoticeProps) {
  return (
    <Page className={styles.notice}>
      <BackButton />
      <Body text={text} />
    </Page>
  )
}

const LoadingNotice = ({ text }: StandInProps) => (
  <section className={styles.loading}>
    <LoadingMark label={text} size={SIZES.loadingMark} />
  </section>
)

const WordsNotice = ({ text }: StandInProps) => <Notice text={text} />

// The page while it is read: the loading mark, said aloud.
const DetailLoading = ({ text }: StandInProps) => <DetailNotice Body={LoadingNotice} text={text} />

// The page missing from the server or not read: its words.
const DetailWords = ({ text }: StandInProps) => <DetailNotice Body={WordsNotice} text={text} />

type DetailReadyProps = {
  // The page itself, drawn once it is read.
  render: () => ReactNode
}

function DetailReady({ render }: DetailReadyProps) {
  return render()
}

type DetailViewsProps = {
  [DETAIL_PAGE_KINDS.loading]: StandInProps
  [DETAIL_PAGE_KINDS.notice]: StandInProps
  [DETAIL_PAGE_KINDS.ready]: DetailReadyProps
}

// What a page reading one thing draws: what it says while it has nothing to show, else itself.
const DETAIL_VIEWS = {
  [DETAIL_PAGE_KINDS.loading]: DetailLoading,
  [DETAIL_PAGE_KINDS.notice]: DetailWords,
  [DETAIL_PAGE_KINDS.ready]: DetailReady,
} as const satisfies ViewsOf<DetailViewsProps>

type DetailViewOfProps<T> = {
  page: DetailPage<T>
  children: (data: T) => ReactNode
}

const detailViewOf = <T,>({ page, children }: DetailViewOfProps<T>): ViewOf<DetailViewsProps> => {
  if (page.kind !== DETAIL_PAGE_KINDS.ready) return { key: page.kind, props: { text: page.text } }
  const { details } = page
  return { key: DETAIL_PAGE_KINDS.ready, props: { render: () => children(details) } }
}

type DetailRouteProps<T, Key extends QueryKey> = Pick<DetailViewOfProps<T>, 'children'> & {
  copy: DetailCopy
  // The query for the thing the address names by `id`, which is null when it names none.
  queryOf: (id: number | null) => UseQueryOptions<T, Error, T, Key>
}

/**
 * A page reading one thing from its address: the page once it is read, else that it is
 * opening, missing from the server, or could not be read, with the way back.
 */
export function DetailRoute<T, Key extends QueryKey>({
  queryOf,
  copy,
  children,
}: DetailRouteProps<T, Key>) {
  const id = routeIdOf(useParams()[WREN_ROUTE_PARAMS.id])
  const page = useDetailPage({ id, query: queryOf(id), copy })
  return (
    <KeyedView<DetailViewsProps> view={detailViewOf({ page, children })} views={DETAIL_VIEWS} />
  )
}
