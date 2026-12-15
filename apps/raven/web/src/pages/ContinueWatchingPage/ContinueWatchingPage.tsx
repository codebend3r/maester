import { useQuery } from '@tanstack/react-query'
import { HOME } from '@/components/BackButton/BackButton'
import { Loading } from '@/components/Skeleton/Skeleton'
import { homeInProgressQuery } from '@/lib/queries'
import { CONTINUE_WATCHING_COPY } from '@/pages/ContinueWatchingPage/copy'
import styles from '@/pages/ContinueWatchingPage/ContinueWatchingPage.module.scss'
import { ContinueTiles } from '@/pages/HomePage/ContinueWatching'
import { ContinueTileShapes } from '@/pages/HomePage/HomeSkeleton'
import { Alert, ALERT_TONES } from '@/components/Alert/Alert'
import { MENU_PAGE_SPACINGS, MenuPage } from '@/components/MenuPage/MenuPage'

// How many tiles stand in while the list is read: three rows of two.
const SKELETON_COUNT = 6

/**
 * `/continue-watching`: every video in progress, the most recently watched
 * first, as the tiles the home page shows the first few of.
 */
export const ContinueWatchingPage = () => {
  const home = useQuery(homeInProgressQuery)
  const entries = home.data ?? []
  return (
    <MenuPage
      icon="continue"
      title={CONTINUE_WATCHING_COPY.title}
      back={HOME}
      aside={<p className={styles.intro}>{CONTINUE_WATCHING_COPY.intro}</p>}
      spacing={MENU_PAGE_SPACINGS.close}
    >
      {home.isError && <Alert tone={ALERT_TONES.muted}>{home.error.message}</Alert>}
      {home.isPending && (
        <Loading label={CONTINUE_WATCHING_COPY.loading}>
          <ContinueTileShapes count={SKELETON_COUNT} />
        </Loading>
      )}
      {home.isSuccess && entries.length === 0 && (
        <p className={styles.message}>{CONTINUE_WATCHING_COPY.empty}</p>
      )}
      {entries.length > 0 && <ContinueTiles entries={entries} />}
    </MenuPage>
  )
}
