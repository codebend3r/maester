import { useQueries } from '@tanstack/react-query'
import { type ComponentType, type ReactNode, useId } from 'react'
import { BINGE_LISTS, type BingeList, ITEM_TYPES, type ItemDetails } from '@raven/core'
import { Button, ButtonLink, Icon } from '@raven/ui'
import { BackButton, HOME } from '@/components/BackButton/BackButton'
import { PageTitle } from '@/components/PageTitle/PageTitle'
import { SectionHeading } from '@/components/SectionHeading/SectionHeading'
import { BingeCard, BingeCardSkeleton } from '@/components/BingeCard/BingeCard'
import { Loading } from '@/components/Skeleton/Skeleton'
import { BINGE_COPY } from '@/lib/binge'
import { bingeQuery } from '@/lib/bingeQuery'
import { useBingeProfile, useSetBinge } from '@/lib/useBinge'
import styles from '@/pages/BingePage/BingePage.module.scss'
import { BingeRow, BingeRowSkeleton } from '@/pages/BingePage/BingeRow'
import { APP_PATHS } from '@/lib/appPaths'
import { Alert } from '@/components/Alert/Alert'

// How many rows stand in on the Binge page before the list says how many it holds.
const UNKNOWN_SKELETON_COUNT = 2

// One of the binge lists read: its shows, whether any is still on its way, and those that could not be read.
const useBingeShows = (list: BingeList) => {
  const { [list]: ids, isPending: isListPending } = useBingeProfile()
  const queries = useQueries({ queries: ids.map((id) => bingeQuery(id)) })
  const shows = queries.flatMap((query) =>
    query.isSuccess && query.data !== null && query.data.type === ITEM_TYPES.show
      ? [query.data]
      : [],
  )
  const failures = queries.flatMap((query, index) => {
    const id = ids[index]
    return id !== undefined &&
      (query.isError ||
        (query.isSuccess && (query.data === null || query.data.type !== ITEM_TYPES.show)))
      ? [{ id, query }]
      : []
  })
  return {
    ids,
    isListPending,
    isPending: queries.some((query) => query.isPending),
    shows,
    failures,
  }
}

// How the Binge shows are laid out: Home's grid of cards, or the page's list of rows.
const BINGE_LAYOUT_KEYS = { grid: 'grid', list: 'list' } as const

type BingeLayoutKey = (typeof BINGE_LAYOUT_KEYS)[keyof typeof BINGE_LAYOUT_KEYS]

type BingeShowProps = { details: ItemDetails }

type BingeLayout = {
  className: string | undefined
  Show: ComponentType<BingeShowProps>
  Skeleton: ComponentType
}

const BINGE_LAYOUTS = {
  [BINGE_LAYOUT_KEYS.grid]: {
    className: styles.grid,
    Show: BingeCard,
    Skeleton: BingeCardSkeleton,
  },
  [BINGE_LAYOUT_KEYS.list]: { className: styles.list, Show: BingeRow, Skeleton: BingeRowSkeleton },
} as const satisfies Record<BingeLayoutKey, BingeLayout>

type BingeShowsProps = {
  layout: BingeLayoutKey
  shows: readonly ItemDetails[]
  // How many stand in while no show has arrived; none draws nothing then.
  skeletons: number
}

// The shows in their layout; until one arrives, stand-ins of their shape.
const BingeShows = ({ layout, shows, skeletons }: BingeShowsProps) => {
  const { className, Show, Skeleton } = BINGE_LAYOUTS[layout]
  return (
    <>
      {shows.length === 0 && skeletons > 0 && (
        <Loading label={BINGE_COPY.loading}>
          <ul className={className}>
            {Array.from({ length: skeletons }, (_, index) => (
              <Skeleton key={index} />
            ))}
          </ul>
        </Loading>
      )}
      {shows.length > 0 && (
        <ul className={className}>
          {shows.map((item) => (
            <Show key={item.id} details={item} />
          ))}
        </ul>
      )}
    </>
  )
}

/**
 * Home's Binge section, first on the page and right under its title: drawn once the list says
 * it holds shows, with cards of their shape until they arrive, and nothing for a list that is
 * empty. It shows no heading, so the cards start as high as they can; its name is for screen readers.
 */
export const HomeBinge = () => {
  const { ids, isPending, shows } = useBingeShows(BINGE_LISTS.current)
  return (
    (shows.length > 0 || isPending) && (
      <section className={styles.section} aria-label={BINGE_COPY.title}>
        <BingeShows
          layout={BINGE_LAYOUT_KEYS.grid}
          shows={shows}
          skeletons={isPending ? ids.length : 0}
        />
      </section>
    )
  )
}

type PageSkeletonCountProps = { isListPending: boolean; isPending: boolean; count: number }

// How many rows stand in on the page: a guess before the list is read, then one per show on its way.
const pageSkeletonCountOf = ({ isListPending, isPending, count }: PageSkeletonCountProps) => {
  if (isListPending) return UNKNOWN_SKELETON_COUNT
  return isPending ? count : 0
}

// The way to find shows, which stands in the current list while it is empty.
const BingeEmpty = () => (
  <section className={styles.empty}>
    <Icon name="playback" size={40} />
    <h3>{BINGE_COPY.emptyTitle}</h3>
    <p>{BINGE_COPY.emptyBody}</p>
    <p>{BINGE_COPY.emptyHelp}</p>
    <ButtonLink to={APP_PATHS.libraries} icon="libraries">
      {BINGE_COPY.browse}
    </ButtonLink>
  </section>
)

type BingeListSectionProps = {
  list: BingeList
  heading: string
  // What stands in the section while its list is empty; null draws no section then.
  empty: ReactNode | null
}

/**
 * One of the Binge page's lists under its heading: the way to find shows while it is empty,
 * each show that failed, then a row for each show. The history draws nothing while it is empty.
 */
const BingeListSection = ({ list, heading, empty }: BingeListSectionProps) => {
  const { ids, isListPending, isPending, shows, failures } = useBingeShows(list)
  const setBinge = useSetBinge()
  const headingId = useId()
  const isEmpty = !isListPending && ids.length === 0
  return (
    (empty !== null || ids.length > 0) && (
      <section className={styles.section} aria-labelledby={headingId}>
        <SectionHeading id={headingId}>{heading}</SectionHeading>
        {isEmpty && empty}
        {failures.map(({ id, query }) => (
          <section key={id} className={styles.failure}>
            <Alert>{BINGE_COPY.unavailable}</Alert>
            <Button
              onClick={() => {
                query.refetch().catch(() => undefined)
              }}
            >
              {BINGE_COPY.retry}
            </Button>
            <Button onClick={() => setBinge.mutate({ id, binge: false })}>
              {BINGE_COPY.remove}
            </Button>
          </section>
        ))}
        <BingeShows
          layout={BINGE_LAYOUT_KEYS.list}
          shows={shows}
          skeletons={pageSkeletonCountOf({ isListPending, isPending, count: ids.length })}
        />
      </section>
    )
  )
}

export const BingePage = () => {
  const titleId = useId()
  return (
    <section className={styles.page} aria-labelledby={titleId}>
      <BackButton fallback={HOME} />
      <PageTitle id={titleId} icon="popcorn">
        {BINGE_COPY.title}
      </PageTitle>
      <BingeListSection
        list={BINGE_LISTS.current}
        heading={BINGE_COPY.current}
        empty={<BingeEmpty />}
      />
      <BingeListSection list={BINGE_LISTS.history} heading={BINGE_COPY.history} empty={null} />
    </section>
  )
}
