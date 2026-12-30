import { keepPreviousData, useQueries, useQuery, type UseQueryResult } from '@tanstack/react-query'
import { useRouter } from 'expo-router'
import { useMemo } from 'react'
import {
  BINGE_LISTS,
  type DateFormat,
  type Hero,
  type HomeRow,
  type Library,
  type PosterEntry,
  type ShelfOrder,
  homeLibrariesOf,
  shelfOrderOf,
} from '@raven/core'
import { KeyedView, type ViewOf, type ViewsOf } from '@raven/ui/headless'

import type { BingeCard } from '@/queries/bingeCards'
import type { Pictures } from '@/queries/cards'
import { type HeroSlide, heroArtLibrariesOf, heroSlidesOf } from '@/queries/heroSlides'
import {
  type ShelfView,
  continueShelvesOf,
  continueShownOf,
  homeRowSizeOf,
  libraryShelfOf,
  waitingShelfOf,
} from '@/queries/homeShelves'
import { showArtIdsOf } from '@/queries/showArt'
import { useOwnerId } from '@/account/useOwnerId'
import { usePinnedHere } from '@/queries/accountPins'
import { useDateFormat } from '@/queries/accountPreferences'
import { openPinned, usePinnedLibraries } from '@/queries/pinnedLibraries'
import { useShowArts } from '@/queries/useShowArts'
import type { AppQueries } from '@/queries/useAppQueries'
import { ServerScreen } from '@/screens/ServerScreen'
import { usePictures } from '@/queries/usePictures'
import { useBingeCards } from '@/queries/useBingeCards'
import { BingeShelf, HomeHero, hasTitleArt, Loading, Shelf, Shelves } from '@/layouts'
import type { LoadingProps } from '@/layouts/loadingKit'
import type { ShelfOpened, ShelfProps, ShelvesProps } from '@/layouts/shelfKit'
import { APP_ROUTES, ROUTE_TARGETS, type RouteTarget, hrefOf } from '@/routes'
import { HOME_COPY } from '@/screens/copy'
import { shelfOrdersOn, useLibraryViews } from '@/stores/libraryViews'

// A library with a shelf on Home, in the order Home draws them, and the order its shelf is turned to.
type HomeLibrary = { libraryId: number; library: Library; order: ShelfOrder }

type Queries = AppQueries['queries']

// What a library's shelf on Home is drawn with, besides the shelf itself.
type LibraryShelfProps = Omit<ShelfProps, 'shelf'> & {
  queries: Queries
  library: Library
  order: ShelfOrder
  pictures: Pictures
  format: DateFormat
}

/**
 * A library's shelf from its row (`GET /api/home/rows/:id`): its shows, videos or albums, read
 * only once the shelf is drawn, which the shelves do only as the page comes near it. An empty
 * band as tall as its cards will be stands in while the row is read, and no cards where it cannot
 * be. Turned to its other order, it keeps the cards it has until the other order's are read.
 * Built only when the row, the order or the pictures change, never on every render of Home.
 */
const LibraryShelf = ({
  queries,
  library,
  order,
  pictures,
  format,
  ...props
}: LibraryShelfProps) => {
  const { data: row, isError: isFailed } = useQuery({
    ...queries.homeRowQuery({ libraryId: library.id, order }),
    placeholderData: keepPreviousData,
  })
  const shelf = useMemo((): ShelfView => {
    if (row !== undefined) return libraryShelfOf({ row, library, order, format, ...pictures })
    const waiting = waitingShelfOf({ library, order })
    return isFailed ? { ...waiting, waitingFor: null } : waiting
  }, [row, isFailed, library, order, format, pictures])
  return <Shelf shelf={shelf} {...props} />
}

// The libraries whose rows are read and hold nothing, by id.
const emptyIdsOf = (results: UseQueryResult<HomeRow>[]): number[] =>
  results.flatMap(({ data }) =>
    data !== undefined && homeRowSizeOf(data) === 0 ? [data.libraryId] : [],
  )

type UseEmptyRowsProps = { queries: Queries; rows: readonly HomeLibrary[] }

/**
 * The libraries on Home whose rows are read and empty, as each shelf reads its own row: these
 * only watch the cache, never ask, so the opening focus can pass over an empty shelf to the next.
 */
const useEmptyRows = ({ queries, rows }: UseEmptyRowsProps): ReadonlySet<number> => {
  const emptyIds = useQueries({
    queries: rows.map(({ libraryId, order }) => ({
      ...queries.homeRowQuery({ libraryId, order }),
      enabled: false,
    })),
    combine: emptyIdsOf,
  })
  return useMemo(() => new Set(emptyIds), [emptyIds])
}

type HomeShelvesProps = {
  queries: Queries
  // The shows the viewer binges, first on the page; none leaves the hero at the top.
  binge: readonly BingeCard[]
  // The titles the hero takes turns with, over the shelves; none leaves the shelves at the top.
  slides: readonly HeroSlide[]
  // Continue watching, while anything is in progress.
  continuing: readonly ShelfView[]
  // The libraries with a shelf on Home, each read as it comes near.
  rows: readonly HomeLibrary[]
  pictures: Pictures | null
  format: DateFormat
  notice: string | null
  libraries: ShelvesProps['libraries']
  // Turns a library's shelf to its other order.
  onTurnOrder: (libraryId: number) => void
}

/**
 * Home: the shows the viewer binges, then the hero, then Continue watching and the library
 * shelves, beside the side menu on a TV. The focus starts on the first binge card, else on the
 * hero's Play, else on the first card.
 */
const HomeShelves = ({
  queries,
  binge,
  slides,
  continuing,
  rows,
  pictures,
  format,
  notice,
  libraries,
  onTurnOrder,
}: HomeShelvesProps) => {
  const router = useRouter()
  const emptyRows = useEmptyRows({ queries, rows })
  const hasBinge = binge.length > 0
  const hasHero = slides.length > 0
  const isAboveShelves = hasBinge || hasHero

  // Focus starts on Binge, then the hero, else on a card: Continue watching's, else the first library's that has one.
  const focusRow =
    isAboveShelves || continuing.length > 0
      ? -1
      : rows.findIndex(({ libraryId }) => !emptyRows.has(libraryId))

  const go = (target: RouteTarget) => router.push(hrefOf(target))
  const open = ({ target }: ShelfOpened) => go(target)
  const openContinue = () => router.push(APP_ROUTES.continueWatching)

  const openLibrary = (libraryId: number) =>
    router.push(hrefOf({ kind: ROUTE_TARGETS.library, libraryId, query: '' }))

  return (
    <Shelves
      isBingeFirst={hasBinge}
      isFullBleed={isAboveShelves}
      notice={notice}
      libraries={libraries}
      onOpenLibrary={openLibrary}
      onOpenPinned={(library) => openPinned({ library, go: (href) => router.push(href) })}
      onSearch={() => router.push(APP_ROUTES.search)}
      onSettings={() => router.push(APP_ROUTES.settings)}
      title={HOME_COPY.title}
    >
      {hasBinge && <BingeShelf key="binge" cards={binge} isFirst onOpen={go} />}
      {hasHero && <HomeHero key="hero" isPreferred={!hasBinge} onOpen={go} slides={slides} />}
      {continuing.map((shelf) => (
        <Shelf
          key={shelf.key}
          isFirst={!isAboveShelves}
          onOpen={open}
          onOpenContinue={openContinue}
          onOpenLibrary={openLibrary}
          shelf={shelf}
        />
      ))}
      {pictures !== null &&
        rows.map(({ libraryId, library, order }, index) => (
          <LibraryShelf
            key={libraryId}
            format={format}
            isFirst={index === focusRow}
            library={library}
            onOpen={open}
            onOpenContinue={openContinue}
            onOpenLibrary={openLibrary}
            onTurnOrder={onTurnOrder}
            order={order}
            pictures={pictures}
            queries={queries}
          />
        ))}
    </Shelves>
  )
}

// What Home draws: the mark while the shelves load, then the shelves.
const HOME_VIEW_KEYS = { loading: 'loading', shelves: 'shelves' } as const

type HomeViewProps = {
  [HOME_VIEW_KEYS.loading]: LoadingProps
  [HOME_VIEW_KEYS.shelves]: HomeShelvesProps
}

const HOME_VIEWS = {
  [HOME_VIEW_KEYS.loading]: Loading,
  [HOME_VIEW_KEYS.shelves]: HomeShelves,
} as const satisfies ViewsOf<HomeViewProps>

type ServerHomeProps = { session: AppQueries }

// One empty list while nothing in progress is read, so its art's ids are not worked out again.
const NO_ENTRIES: readonly PosterEntry[] = []

// The same for the hero's titles, while they are read or where the hero wears no title art.
const NO_HERO: Hero = []

const ServerHome = ({ session }: ServerHomeProps) => {
  const { server, api, queries } = session
  const inProgress = useQuery(queries.homeInProgressQuery)
  const pinnedHere = usePinnedHere({ queries })
  const isOwner = useOwnerId(session) !== null
  const pinnedLibraries = usePinnedLibraries({ queries })
  const hero = useQuery(queries.heroQuery)
  const choices = useLibraryViews((state) => state.choices)
  const turnShelfOrder = useLibraryViews((state) => state.turnShelfOrder)
  const orders = useMemo(
    () => shelfOrdersOn({ choices, serverId: server.id }),
    [choices, server.id],
  )
  const libraries = useQuery(queries.librariesQuery)
  const pictures = usePictures({ server, api })
  const format = useDateFormat()
  const binge = useBingeCards({ queries, pictures, list: BINGE_LISTS.current })
  const entries = inProgress.data ?? NO_ENTRIES
  // Only the cards Continue watching draws wear their show's art, so only theirs is read.
  const arts = useShowArts({ queries, ids: showArtIdsOf(continueShownOf(entries)), pictures })

  /**
   * Built only when what they are made of changes, never on every render: Home renders again as
   * each of its queries lands, and on a TV's Hermes building hundreds of cards each time held
   * the remote's focus back for seconds.
   */
  const continuing = useMemo(
    () => (pictures === null ? [] : continueShelvesOf({ entries, arts, ...pictures })),
    [entries, arts, pictures],
  )
  // The libraries home shows, as the server's `GET /api/home` chose them: every one listed but those still locked.
  const rows = useMemo(
    (): HomeLibrary[] =>
      homeLibrariesOf({ libraries: libraries.data ?? [], pinnedHere }).map((library) => ({
        libraryId: library.id,
        library,
        order: shelfOrderOf({ orders, libraryId: library.id }),
      })),
    [libraries.data, orders, pinnedHere],
  )
  const heroLibraries = useMemo(
    () => heroArtLibrariesOf(hasTitleArt ? (hero.data ?? NO_HERO) : NO_HERO),
    [hero.data],
  )
  const heroArts = useShowArts({
    queries,
    ids: [...heroLibraries.keys()],
    libraries: heroLibraries,
    pictures,
  })
  const slides = useMemo(
    () =>
      hero.data === undefined || libraries.data === undefined || pictures === null
        ? []
        : heroSlidesOf({ hero: hero.data, libraries: libraries.data, arts: heroArts, ...pictures }),
    [hero.data, libraries.data, heroArts, pictures],
  )
  const failure = inProgress.error ?? libraries.error
  const isRead = inProgress.isSuccess && libraries.isSuccess && pictures !== null
  const isBare = isRead && entries.length === 0 && rows.length === 0
  // The hero is waited for, so its Play is there to take the opening focus; one that fails is left out.
  const isLoading = failure === null && (!isRead || hero.isPending)
  const notice = ((): string | null => {
    if (failure !== null) return failure.message
    if (!isBare) return null
    return isOwner ? HOME_COPY.bare : HOME_COPY.bareForMembers
  })()

  const view: ViewOf<HomeViewProps> = isLoading
    ? { key: HOME_VIEW_KEYS.loading, props: { label: HOME_COPY.loading, isHome: true } }
    : {
        key: HOME_VIEW_KEYS.shelves,
        props: {
          queries,
          binge,
          slides,
          continuing,
          rows,
          pictures,
          format,
          notice,
          libraries: pinnedLibraries,
          onTurnOrder: (libraryId) => turnShelfOrder({ serverId: server.id, libraryId }),
        },
      }
  return <KeyedView<HomeViewProps> view={view} views={HOME_VIEWS} />
}

/**
 * `/`: the shows being binged, the featured titles, what is being watched, then each pinned
 * library's newest arrivals, or its newest releases once its toggle turns it, as shelves of
 * cards. Each library's shelf is read only as the page comes near it, so opening Home asks the
 * server for what is at its top alone. A card opens its item, a library shelf's See all the
 * library, and Search the search through every library. Each server gets a Home of its own, so
 * nothing one showed, its scroll or its focus, carries over to the next.
 */
export const Home = () => {
  return <ServerScreen>{({ session }) => <ServerHome session={session} />}</ServerScreen>
}
