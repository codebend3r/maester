import {
  REQUESTS_COPY,
  type UpcomingShelf,
  REQUESTS_SHELF_KINDS,
  upcomingShelfCardsOf,
} from '@raven/core'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { useEffect } from 'react'
import { Button } from '@raven/ui'
import { Loading, SkeletonCards } from '@/components/Skeleton/Skeleton'
import { TmdbCredit } from '@/components/TmdbCredit/TmdbCredit'
import { COMMON_COPY } from '@/lib/copy'
import { requestsQuery, upcomingShelfQuery } from '@/lib/queries'
import { useOnScreen } from '@/lib/useOnScreen'
import styles from '@/pages/ComingSoonPage/UpcomingShelfPage.module.scss'
import { UpcomingCard } from '@/pages/ComingSoonPage/UpcomingCard'
import { useHideRequested } from '@/pages/ComingSoonPage/useHideRequested'
import { APP_PATHS } from '@/lib/appPaths'
import { CARD_PICTURES } from '@/lib/cardPictures'
import { Alert, ALERT_TONES } from '@/components/Alert/Alert'
import { MENU_PAGE_SPACINGS, MenuPage } from '@/components/MenuPage/MenuPage'

// How far below the screen the end of the list is when the next page is asked for.
const READ_AHEAD = '800px'

// How many stand-ins hold the place of the first page.
const FIRST_PAGE_STAND_INS = 16

const BACK_TO_REQUESTS = { to: APP_PATHS.comingSoon, label: REQUESTS_COPY.title } as const

type ShelfTitlesProps = {
  shelf: UpcomingShelf
  // Whether the titles someone asked for, or a downloader holds, are left out.
  isHidingRequested: boolean
}

// The shelf's titles, the most popular first, reading the next page as the end of the list nears.
const ShelfTitles = ({ shelf, isHidingRequested }: ShelfTitlesProps) => {
  const titles = useInfiniteQuery(upcomingShelfQuery(shelf))
  const { ref: endRef, isOnScreen: isEndInReach } = useOnScreen(READ_AHEAD)
  const { hasNextPage, isFetchingNextPage, isFetchNextPageError, isError, fetchNextPage } = titles
  // Asks again after each page while the end is still in reach, since a short page leaves it there.
  useEffect(() => {
    if (!isEndInReach || !hasNextPage || isFetchingNextPage || isError) return
    fetchNextPage().catch(() => undefined)
  }, [isEndInReach, hasNextPage, isFetchingNextPage, isError, fetchNextPage])
  // Read for the filter alone; the cards read it for themselves.
  const { data: requests } = useQuery({ ...requestsQuery, enabled: isHidingRequested })
  const { cards, isAllRequested } = upcomingShelfCardsOf({
    shelf,
    pages: titles.data?.pages ?? [],
    list: requests,
    isHidingRequested,
  })
  return (
    <>
      {titles.isError && !isFetchNextPageError && (
        <Alert tone={ALERT_TONES.muted}>{titles.error.message}</Alert>
      )}
      {titles.isPending && (
        <Loading label={REQUESTS_COPY.loading}>
          <ul className={styles.grid}>
            <SkeletonCards picture={CARD_PICTURES.poster} count={FIRST_PAGE_STAND_INS} />
          </ul>
        </Loading>
      )}
      {titles.isSuccess && cards.length === 0 && !isAllRequested && !hasNextPage && (
        <p className={styles.message}>{REQUESTS_COPY.empty}</p>
      )}
      {isAllRequested && !hasNextPage && (
        <p className={styles.message}>{REQUESTS_COPY.shelfPage.allRequested}</p>
      )}
      {cards.length > 0 && (
        <ul className={styles.grid}>
          {cards.map(({ key, title }) => (
            <UpcomingCard key={key} title={title} isKindShown={REQUESTS_SHELF_KINDS[shelf]} />
          ))}
        </ul>
      )}
      {isFetchingNextPage && (
        <Loading label={REQUESTS_COPY.shelfPage.loadingMore[shelf]}>
          <ul className={styles.grid}>
            <SkeletonCards picture={CARD_PICTURES.poster} count={FIRST_PAGE_STAND_INS} />
          </ul>
        </Loading>
      )}
      {isFetchNextPageError && !isFetchingNextPage && (
        <div className={styles.failed}>
          <Alert tone={ALERT_TONES.muted}>{titles.error?.message ?? ''}</Alert>
          <Button onClick={() => fetchNextPage().catch(() => undefined)}>
            {COMMON_COPY.tryAgain}
          </Button>
        </div>
      )}
      <div ref={endRef} className={styles.end} aria-hidden="true" />
    </>
  )
}

type UpcomingShelfPageProps = { shelf: UpcomingShelf }

/**
 * `/coming-soon/<shelf>`: every title on one of Requests' Discover shelves, the
 * most popular first, more read as the viewer scrolls; each card opens the
 * title's own page. A checkbox, off at first, leaves out what is requested
 * already: asked for by anyone, or held by a downloader. It stays as it was
 * left across the shelf pages, and the address says so while it is on.
 */
export const UpcomingShelfPage = ({ shelf }: UpcomingShelfPageProps) => {
  const [isHidingRequested, setHidingRequested] = useHideRequested()
  return (
    <MenuPage
      icon="calendar"
      title={REQUESTS_COPY.shelves[shelf]}
      back={BACK_TO_REQUESTS}
      aside={
        <>
          <p className={styles.intro}>{REQUESTS_COPY.shelfPage.intros[shelf]}</p>
          <label className={styles.filter}>
            <input
              type="checkbox"
              checked={isHidingRequested}
              onChange={(event) => setHidingRequested(event.target.checked)}
            />
            {REQUESTS_COPY.shelfPage.hideRequested}
          </label>
        </>
      }
      spacing={MENU_PAGE_SPACINGS.close}
    >
      <ShelfTitles key={shelf} shelf={shelf} isHidingRequested={isHidingRequested} />
      <TmdbCredit />
    </MenuPage>
  )
}
