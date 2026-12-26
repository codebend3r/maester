import {
  LIBRARY_VIEWS,
  REQUESTS_COPY,
  type UpcomingShelf as Shelf,
  type UpcomingShelfCards,
  isUpcomingShelf,
  upcomingShelfCardsOf,
} from '@raven/core'
import { KeyedView, type ViewOf, type ViewsOf, heldTitlesOptions } from '@raven/ui/headless'
import { useInfiniteQuery, useQueries, useQuery } from '@tanstack/react-query'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useState } from 'react'

import { Grid, ItemNotice, ToolButton } from '@/layouts'
import { GRID_MORES, type GridMore } from '@/layouts/gridKit'
import { type PageNotice, loadingNotice, wordsNotice } from '@/layouts/loadingKit'
import { useGoBack } from '@/layouts/useGoBack'
import { upcomingShelfSectionsOf } from '@/queries/upcomingCards'
import type { AppQueries } from '@/queries/useAppQueries'
import { usePictures } from '@/queries/usePictures'
import { APP_ROUTE_PARAMS, hrefOf } from '@/routes'
import { UPCOMING_SHELF_COPY } from '@/screens/copy'
import { ServerScreen } from '@/screens/ServerScreen'
import { useToday } from '@/screens/useToday'
import { useAppPrefs } from '@/stores/appPrefs'
import { APP_ICONS } from '@/theme/icons'

type NoticeOfProps = Pick<UpcomingShelfCards, 'cards' | 'isAllRequested'> & {
  // Whether the pictures can be asked for and the first page has been read, or failed.
  isReady: boolean
  hasFailed: boolean
  hasNextPage: boolean
}

/**
 * What stands in place of the cards: the loading mark until some come, and that there are none, or
 * that all of them are requested, only once there is no page left to read. A page that failed says
 * so at the list's foot, with its way to try again.
 */
const noticeOf = ({
  cards,
  isAllRequested,
  isReady,
  hasFailed,
  hasNextPage,
}: NoticeOfProps): PageNotice | null => {
  if (!isReady) return loadingNotice(REQUESTS_COPY.loading)
  if (cards.length > 0 || hasFailed || hasNextPage) return null
  return wordsNotice(isAllRequested ? REQUESTS_COPY.shelfPage.allRequested : REQUESTS_COPY.empty)
}

type ShelfPageProps = { session: AppQueries; shelf: Shelf }

const ShelfPage = ({ session, shelf }: ShelfPageProps) => {
  const { server, api, queries } = session
  const router = useRouter()
  const goBack = useGoBack()
  const pictures = usePictures({ server, api })
  const isHidingRequested = useAppPrefs((prefs) => prefs.isHidingRequested)
  const changePrefs = useAppPrefs((prefs) => prefs.change)
  const requests = useQuery(queries.requestsQuery)
  const titles = useInfiniteQuery(queries.upcomingShelfQuery(shelf))
  const { fetchNextPage, hasNextPage, isError, isFetching, isFetchingNextPage } = titles
  // How many cards, from the first, the list has on or near the screen.
  const [reached, setReached] = useState(0)
  const today = useToday()
  const { cards, isAllRequested } = upcomingShelfCardsOf({
    shelf,
    pages: titles.data?.pages ?? [],
    list: requests.data,
    isHidingRequested,
  })
  const held = useQueries(
    heldTitlesOptions({ queries, titles: cards.slice(0, reached).map(({ title }) => title) }),
  )
  const isEndNear = reached >= cards.length

  /**
   * Asks for the next page as the end of what is read comes near, and again after each page while
   * it is still near, since a page whose titles are all hidden adds no card. A failed page waits
   * for the viewer to ask again.
   */
  useEffect(() => {
    if (!isEndNear || !hasNextPage || isFetching || isError) return
    fetchNextPage({ cancelRefetch: false }).catch(() => undefined)
  }, [isEndNear, hasNextPage, isFetching, isError, fetchNextPage])

  const retry = () => {
    const asked = titles.isFetchNextPageError
      ? fetchNextPage({ cancelRefetch: false })
      : titles.refetch()
    asked.catch(() => undefined)
  }

  const moreOf = (): GridMore | null => {
    if (isFetchingNextPage) {
      return { kind: GRID_MORES.loading, label: REQUESTS_COPY.shelfPage.loadingMore[shelf] }
    }
    if (titles.error === null || isFetching) return null
    return { kind: GRID_MORES.failed, message: titles.error.message, onRetry: retry }
  }

  return (
    <Grid
      hasPosterCaptions
      icon={null}
      jump={null}
      line={REQUESTS_COPY.shelfPage.intros[shelf]}
      more={moreOf()}
      notice={noticeOf({
        cards,
        isAllRequested,
        isReady: pictures !== null && !titles.isPending,
        hasFailed: isError,
        hasNextPage,
      })}
      onBack={goBack}
      onCardsReached={setReached}
      onOpen={({ target }) => router.push(hrefOf(target))}
      search={null}
      sections={
        pictures === null ? [] : upcomingShelfSectionsOf({ shelf, cards, held, today, ...pictures })
      }
      title={REQUESTS_COPY.shelves[shelf]}
      toolbar={
        <ToolButton
          accessibilityLabel={UPCOMING_SHELF_COPY.hideRequested(isHidingRequested)}
          icon={APP_ICONS.check}
          isOn={isHidingRequested}
          label={REQUESTS_COPY.shelfPage.hideRequested}
          onPress={() => changePrefs({ isHidingRequested: !isHidingRequested })}
        />
      }
      view={LIBRARY_VIEWS.grid}
    />
  )
}

type ShelfMissingProps = { onBack: () => void }

// The address names no shelf of Requests.
const ShelfMissing = ({ onBack }: ShelfMissingProps) => (
  <ItemNotice notice={UPCOMING_SHELF_COPY.missing} onBack={onBack} />
)

// Whether the address names one of Requests' shelves.
const SHELF_FINDS = { found: 'found', missing: 'missing' } as const

type ShelfFindProps = {
  [SHELF_FINDS.found]: ShelfPageProps
  [SHELF_FINDS.missing]: ShelfMissingProps
}

const SHELF_FIND_VIEWS = {
  [SHELF_FINDS.found]: ShelfPage,
  [SHELF_FINDS.missing]: ShelfMissing,
} as const satisfies ViewsOf<ShelfFindProps>

type ShelfViewOfProps = ShelfMissingProps & { session: AppQueries; shelf: unknown }

const shelfViewOf = ({ session, shelf, onBack }: ShelfViewOfProps): ViewOf<ShelfFindProps> =>
  isUpcomingShelf(shelf)
    ? { key: SHELF_FINDS.found, props: { session, shelf } }
    : { key: SHELF_FINDS.missing, props: { onBack } }

/**
 * `/coming-soon/[shelf]`: every title on one of Requests' shelves, the web's page at the web's
 * path, which the shelf's heading on Requests opens. The titles are a grid of posters, the most
 * popular first, and the next page is read as the end of what is there comes near, under the
 * thumb and on a TV alike. Hide requested leaves out what someone asked for, kept on this device
 * across the shelves.
 */
export const UpcomingShelf = () => {
  const shelf = useLocalSearchParams()[APP_ROUTE_PARAMS.shelf]
  const onBack = useGoBack()
  return (
    <ServerScreen>
      {({ session }) => (
        <KeyedView<ShelfFindProps>
          view={shelfViewOf({ session, shelf, onBack })}
          views={SHELF_FIND_VIEWS}
        />
      )}
    </ServerScreen>
  )
}
