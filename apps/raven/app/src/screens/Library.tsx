import {
  type Library as LibraryRecord,
  type LibraryKind,
  type LibrarySettings,
  type ListingFilters,
  type MediaItem,
  type PosterEntry,
  STUDIOS_COPY,
  LIBRARY_VIEWS,
  LISTING_PAGE,
  MEDIA_SORTS,
  emptyListingMessage,
  isScanning,
  isString,
  libraryIconOf,
  listsShows,
  plural,
  routeIdOf,
  routeState,
  pickedCount,
  shuffleChoices,
  isMusicLibrary,
} from '@raven/core'
import {
  LIBRARY_LOCK_STATES,
  type LibraryLock,
  useSearch,
  KeyedView,
  type ViewOf,
  type ViewsOf,
  lockState,
} from '@raven/ui/headless'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useState } from 'react'

import { useLibraryDownloadCount } from '@/downloads/useLibraryDownloadCount'
import { LIBRARY_PAGES, type LibraryPage, isLibraryPage } from '@/libraryPages'
import { MusicPages } from '@/music/MusicPages'
import { hasSagas } from '@/queries/sagaCards'
import { DownloadsGrid } from '@/screens/LibraryDownloads'
import type { GridProps } from '@/layouts/gridKit'
import { FavouritesGrid, FinishedGrid, type MarksGridProps } from '@/screens/LibraryMarks'
import { SagasGrid, type SagasGridProps } from '@/screens/LibrarySagas'
import { StudiosGrid, type StudiosGridProps } from '@/screens/LibraryStudios'
import { librarySectionsOf } from '@/queries/libraryGrid'
import type { AppQueries } from '@/queries/useAppQueries'
import { ServerScreen } from '@/screens/ServerScreen'
import { usePictures } from '@/queries/usePictures'
import { Grid, Loading, SearchField } from '@/layouts'
import { APP_ROUTE_PARAMS, hrefOf } from '@/routes'
import { LIBRARY_COPY } from '@/screens/copy'
import {
  LibraryFilter,
  type Narrowing,
  narrowedLineOf,
  useListingFacets,
} from '@/screens/LibraryFilters'
import { InProgressGrid, type InProgressGridProps } from '@/screens/LibraryInProgress'
import { ROUTE_VIEW_KEYS, type RouteViewProps, queryViewOf } from '@/screens/routeView'
import type { ItemNoticeProps } from '@/layouts/itemKit'
import { LibrarySort, LibraryViews, useShuffleAction } from '@/screens/LibraryToolbar'
import { LockedLibrary, type LockedLibraryProps } from '@/screens/LockedLibrary'
import { DOWNLOADS_TAB, type PageFrame, type PageTab, pageChromeOf } from '@/screens/PageTools'
import {
  type LoadingProps,
  type PageNotice,
  loadingNotice,
  wordsNotice,
} from '@/layouts/loadingKit'
import { useGoBack } from '@/layouts/useGoBack'
import { useLibraryListing } from '@/screens/useLibraryListing'
import { useOpenPage } from '@/screens/useOpenPage'
import { dealSeed, useLibraryView } from '@/screens/useLibraryView'
import { APP_ICONS } from '@/theme/icons'

// What each page's button says and draws: the web's names for its tabs.
const PAGE_TABS = {
  [LIBRARY_PAGES.library]: { name: LIBRARY_COPY.all, icon: APP_ICONS.grid },
  [LIBRARY_PAGES.continue]: { name: LIBRARY_COPY.inProgressPage, icon: APP_ICONS.history },
  [LIBRARY_PAGES.favourites]: { name: LIBRARY_COPY.favourites, icon: APP_ICONS.heart },
  [LIBRARY_PAGES.downloads]: DOWNLOADS_TAB,
  [LIBRARY_PAGES.sagas]: { name: LIBRARY_COPY.sagas, icon: APP_ICONS.covers },
  [LIBRARY_PAGES.studios]: { name: STUDIOS_COPY.title, icon: APP_ICONS.studio },
  [LIBRARY_PAGES.finished]: { name: LIBRARY_COPY.finishedPage, icon: APP_ICONS.check },
} as const satisfies Record<LibraryPage, PageTab>

type PagesOfProps = {
  kind: LibraryKind
  // How many of its downloads this device lists.
  downloads: number
  // How many studios are behind what it holds; 0 until they are read, and on a server too old to list them.
  studios: number
}

/**
 * The pages a library has, in the order the web's tabs stand: Downloads only while the device
 * holds any of it, Sagas only where files are matched to movies, and Studios only where it has any.
 */
const pagesOf = ({ kind, downloads, studios }: PagesOfProps): LibraryPage[] => {
  const shouldOffer = {
    [LIBRARY_PAGES.library]: true,
    [LIBRARY_PAGES.continue]: true,
    [LIBRARY_PAGES.favourites]: true,
    [LIBRARY_PAGES.downloads]: downloads > 0,
    [LIBRARY_PAGES.sagas]: hasSagas(kind),
    [LIBRARY_PAGES.studios]: studios > 0,
    [LIBRARY_PAGES.finished]: true,
  } as const satisfies Record<LibraryPage, boolean>
  return Object.values(LIBRARY_PAGES).filter((page) => shouldOffer[page])
}

type LineOfProps = { settings: LibrarySettings; library: LibraryRecord; entries: number | null }

/**
 * What a library holds, under its name: a library of shows counts its shows, once they are read,
 * and any other its videos. Its type is not said, since its name says it.
 */
const lineOf = ({ settings, library, entries }: LineOfProps): string | null => {
  if (!listsShows(settings.kind)) return plural({ n: library.itemCount, ...LIBRARY_COPY.videos })
  return entries === null ? null : plural({ n: entries, ...LIBRARY_COPY.shows })
}

type ShuffleChoicesOfProps = {
  api: AppQueries['api']
  library: LibraryRecord
  settings: LibrarySettings
  search: string
  filters: ListingFilters
  // A TV library's files no show was found for, which its shuffle deals from with its shows.
  unmatched: readonly MediaItem[]
}

/**
 * What a library's Shuffle deals from, read as it is pressed and never before: the most a page
 * holds, drawn at random from the whole searched listing by a fresh deal, never the first by
 * name. A TV library deals each show's next episode and its unmatched files, as before.
 */
const shuffleChoicesOf =
  ({ api, library, settings, search, filters, unmatched }: ShuffleChoicesOfProps) =>
  async (): Promise<readonly MediaItem[]> => {
    const page = {
      libraryId: library.id,
      search,
      filters,
      sort: MEDIA_SORTS.random,
      seed: dealSeed(),
      offset: 0,
      limit: LISTING_PAGE.most,
    }
    if (!listsShows(settings.kind)) return (await api.listMediaPage(page)).items
    const { shows } = await api.listShowPage(page)
    return shuffleChoices({ shows, files: [...unmatched] })
  }

// What a library's pages share: the page open, the pages, and the library the toolbar frames.
type LibraryFrame = PageFrame<LibraryPage>

type LibraryGridProps = Narrowing & {
  session: AppQueries
  library: LibraryRecord
  asked: string
  frame: LibraryFrame
}

/**
 * A library once it is known: its cards, laid out as this device last left it, of those its
 * search finds. The search starts on the one it was opened with.
 */
const LibraryGrid = ({ session, library, asked, frame, filters, onFilter }: LibraryGridProps) => {
  const { server, api, queries } = session
  const router = useRouter()
  const goBack = useGoBack()
  const view = useLibraryView({ serverId: server.id, library })
  const search = useSearch({ initial: asked })
  const { settings } = view
  // The cards on or near the screen, as the grid last said, so only their pages are read.
  const [shown, setShown] = useState<readonly string[] | null>(null)
  const { listing, entries, unmatched, jump, error, isStandIn } = useLibraryListing({
    queries,
    library,
    settings,
    search: search.query,
    filters,
    seed: view.seed,
    shown,
  })
  const facets = useListingFacets({ queries, library, search: search.query, filters })
  const isNarrowed = pickedCount(filters) > 0
  const pictures = usePictures({ server, api })
  // Taken once, as the screen opens: render stays pure, and a listing never needs the clock to tick.
  const [now] = useState(() => new Date())

  const sections =
    listing === null || pictures === null
      ? []
      : librarySectionsOf({ settings, listing, now, ...pictures })
  // Nothing matches only once the server says so, not while the last search stands in.
  const empty =
    entries === null || isStandIn
      ? null
      : emptyListingMessage({
          isEmpty: entries === 0 && unmatched.length === 0,
          query: search.query,
          isScanning: isScanning(library.scan),
        })
  const notice = ((): PageNotice | null => {
    if (error !== null && listing === null) return wordsNotice(error.message)
    if (empty !== null) return wordsNotice(isNarrowed ? LIBRARY_COPY.nothingFiltered : empty)
    if (sections.length > 0) return null
    return loadingNotice(
      listsShows(settings.kind) ? LIBRARY_COPY.gathering.shows : LIBRARY_COPY.gathering.videos,
    )
  })()

  const open: GridProps['onOpen'] = ({ target }) => router.push(hrefOf(target))
  const shuffle = useShuffleAction({
    library,
    choicesOf: shuffleChoicesOf({
      api,
      library,
      settings,
      search: search.query,
      filters,
      unmatched,
    }),
  })

  return (
    <Grid
      {...pageChromeOf({
        frame,
        actions: [shuffle],
        tools: (
          <>
            <LibraryFilter
              facets={facets}
              filters={filters}
              library={library}
              onFilter={onFilter}
            />
            <LibrarySort onChange={view.change} settings={settings} />
          </>
        ),
        views: <LibraryViews onChange={view.change} settings={settings} />,
      })}
      icon={libraryIconOf(library.settings)}
      hasSizes={false}
      isNarrowed={isNarrowed}
      isSearched={search.text !== ''}
      jump={empty === null ? jump : null}
      line={narrowedLineOf({ library, facets, filters }) ?? lineOf({ settings, library, entries })}
      notice={notice}
      onBack={goBack}
      onCardsShown={setShown}
      onOpen={open}
      search={<SearchField label={LIBRARY_COPY.search(library.name)} search={search} />}
      sections={sections}
      title={library.name}
      view={settings.view}
    />
  )
}

type LibraryPagesProps = {
  session: AppQueries
  library: LibraryRecord
  asked: string
  // The page the address names, as a studio's way back to its library's studios does; null for none.
  askedPage: LibraryPage | null
}

// What a library's pages draw: the mark while its videos in progress are read, then a page.
const LIBRARY_PAGES_VIEW_KEYS = { loading: 'loading', ...LIBRARY_PAGES } as const

type LibraryPagesViewProps = {
  [LIBRARY_PAGES_VIEW_KEYS.loading]: LoadingProps
  [LIBRARY_PAGES_VIEW_KEYS.continue]: InProgressGridProps
  [LIBRARY_PAGES_VIEW_KEYS.library]: LibraryGridProps
  [LIBRARY_PAGES_VIEW_KEYS.studios]: StudiosGridProps<LibraryPage>
  [LIBRARY_PAGES_VIEW_KEYS.sagas]: SagasGridProps<LibraryPage>
  [LIBRARY_PAGES_VIEW_KEYS.favourites]: MarksGridProps<LibraryPage>
  [LIBRARY_PAGES_VIEW_KEYS.downloads]: MarksGridProps<LibraryPage>
  [LIBRARY_PAGES_VIEW_KEYS.finished]: MarksGridProps<LibraryPage>
}

const LIBRARY_PAGES_VIEWS = {
  [LIBRARY_PAGES_VIEW_KEYS.loading]: Loading,
  [LIBRARY_PAGES_VIEW_KEYS.continue]: InProgressGrid,
  [LIBRARY_PAGES_VIEW_KEYS.library]: LibraryGrid,
  [LIBRARY_PAGES_VIEW_KEYS.studios]: StudiosGrid,
  [LIBRARY_PAGES_VIEW_KEYS.sagas]: SagasGrid,
  [LIBRARY_PAGES_VIEW_KEYS.favourites]: FavouritesGrid,
  [LIBRARY_PAGES_VIEW_KEYS.downloads]: DownloadsGrid,
  [LIBRARY_PAGES_VIEW_KEYS.finished]: FinishedGrid,
} as const satisfies ViewsOf<LibraryPagesViewProps>

type LibraryPagesViewOfProps = Omit<LibraryPagesProps, 'askedPage'> & {
  narrowing: Narrowing
  frame: LibraryFrame
  isWaiting: boolean
  entries: readonly PosterEntry[]
  onBack: () => void
}

const libraryPagesViewOf = ({
  frame,
  isWaiting,
  entries,
  onBack,
  asked,
  narrowing,
  ...shown
}: LibraryPagesViewOfProps): ViewOf<LibraryPagesViewProps> => {
  if (isWaiting) {
    return { key: LIBRARY_PAGES_VIEW_KEYS.loading, props: { label: LIBRARY_COPY.opening, onBack } }
  }
  switch (frame.page) {
    case LIBRARY_PAGES.continue:
      return {
        key: LIBRARY_PAGES_VIEW_KEYS.continue,
        props: { ...shown, ...narrowing, entries, frame },
      }
    case LIBRARY_PAGES.library:
      return {
        key: LIBRARY_PAGES_VIEW_KEYS.library,
        props: { ...shown, ...narrowing, asked, frame },
      }
    case LIBRARY_PAGES.studios:
      return {
        key: LIBRARY_PAGES_VIEW_KEYS.studios,
        props: { session: shown.session, library: shown.library, frame },
      }
    case LIBRARY_PAGES.sagas:
      return { key: LIBRARY_PAGES_VIEW_KEYS.sagas, props: { ...shown, frame } }
    case LIBRARY_PAGES.favourites:
      return { key: LIBRARY_PAGES_VIEW_KEYS.favourites, props: { ...shown, frame } }
    case LIBRARY_PAGES.downloads:
      return { key: LIBRARY_PAGES_VIEW_KEYS.downloads, props: { ...shown, frame } }
    case LIBRARY_PAGES.finished:
      return { key: LIBRARY_PAGES_VIEW_KEYS.finished, props: { ...shown, frame } }
    default: {
      const unknown: never = frame.page
      return unknown
    }
  }
}

const NOTHING_PICKED: ListingFilters = {}

type CountsOfProps = {
  entries: readonly PosterEntry[] | null
  // How many titles the library lists in all, where that has been read.
  titles: number | null
  downloads: number
  studios: number
}

// How many the pages hold that the screen has read anyway: its titles, what is in progress, its downloads and its studios.
const countsOf = ({
  entries,
  titles,
  downloads,
  studios,
}: CountsOfProps): LibraryFrame['counts'] => ({
  ...(titles === null ? {} : { [LIBRARY_PAGES.library]: titles }),
  [LIBRARY_PAGES.studios]: studios,
  ...(entries === null ? {} : { [LIBRARY_PAGES.continue]: entries.length }),
  [LIBRARY_PAGES.downloads]: downloads,
})

/**
 * A library's pages, the web's tabs: All, In progress, Favourites, Downloads while this device
 * holds any of it, in a movie library its Sagas, Studios while it has any, and Finished, with a
 * press to each of the others. It opens on the page the address names, or on All once the library
 * turns out not to have it; with none named, on In progress while anything in it is in progress, so
 * a show is picked up in one press, and on All otherwise. A search handed over opens All too.
 */
const LibraryPages = ({ askedPage, ...props }: LibraryPagesProps) => {
  const goBack = useGoBack()
  const router = useRouter()
  const inProgress = useQuery(props.session.queries.inProgressQuery(props.library.id))
  const downloads = useLibraryDownloadCount({ session: props.session, library: props.library })
  // The list its page draws; the app is not allowed the counts the web reads. A server too old to have it refuses, which is none.
  const listed = useQuery(props.session.queries.studiosQuery(props.library.id))
  const studios = listed.data?.length ?? 0
  const facets = useListingFacets({
    queries: props.session.queries,
    library: props.library,
    search: '',
    filters: NOTHING_PICKED,
  })
  // A library counts its files, which are its titles but in a TV library, whose shows its filters count.
  const titles = listsShows(props.library.settings.kind)
    ? (facets?.whole ?? null)
    : props.library.itemCount
  const entries = inProgress.data ?? null
  const isContinuing =
    askedPage === null && props.asked === '' && entries !== null && entries.length > 0
  const pages = pagesOf({ kind: props.library.settings.kind, downloads, studios })
  const open = useOpenPage({
    pages,
    opening: isContinuing ? LIBRARY_PAGES.continue : LIBRARY_PAGES.library,
  })
  // The address names a page until one is picked here, which then takes the name out of it.
  const page = askedPage !== null && pages.includes(askedPage) ? askedPage : open.page
  const choose = (next: LibraryPage) => {
    open.choose(next)
    if (askedPage !== null) router.setParams({ [APP_ROUTE_PARAMS.page]: '' })
  }
  // Each page keeps its own filters while the library is open: In progress has fewer to offer than All.
  const [narrowed, setNarrowed] = useState<Partial<Record<LibraryPage, ListingFilters>>>({})
  const isListing = askedPage === LIBRARY_PAGES.studios && listed.isPending
  const isOpening = askedPage === null && !open.isChosen
  const view = libraryPagesViewOf({
    ...props,
    frame: {
      page,
      pages,
      tabs: PAGE_TABS,
      counts: countsOf({ entries, titles, downloads, studios }),
      onChange: choose,
      library: props.library,
      api: props.session.api,
    },
    narrowing: {
      filters: narrowed[page] ?? NOTHING_PICKED,
      onFilter: (filters) => setNarrowed((was) => ({ ...was, [page]: filters })),
    },
    isWaiting: isListing || (entries === null && inProgress.isPending && isOpening),
    entries: entries ?? [],
    onBack: goBack,
  })
  return <KeyedView<LibraryPagesViewProps> view={view} views={LIBRARY_PAGES_VIEWS} />
}

// The grid's frame with only a line in it: when the library is not there or could not be read.
const LibraryNotice = ({ notice, onBack }: ItemNoticeProps) => (
  <Grid
    icon={null}
    jump={null}
    line={null}
    notice={wordsNotice(notice)}
    onBack={onBack}
    onOpen={() => undefined}
    search={null}
    sections={[]}
    title={LIBRARY_COPY.library}
    toolbar={null}
    view={LIBRARY_VIEWS.grid}
  />
)

type ServerLibraryProps = {
  session: AppQueries
  id: number | null
  asked: string
  askedPage: LibraryPage | null
}

type ReadyLibraryProps = LibraryPagesProps

// A library of videos once it is known, drawn afresh for each library.
const ReadyLibrary = (props: ReadyLibraryProps) => (
  <LibraryPages key={props.library.id} {...props} />
)

type ReadyMusicProps = Omit<LibraryPagesProps, 'askedPage'>

// A music library once it is known, drawn afresh for each library.
const ReadyMusic = (props: ReadyMusicProps) => <MusicPages key={props.library.id} {...props} />

// What a known library shows: the mark while its lock is asked, the lock, or its pages.
const KNOWN_VIEW_KEYS = {
  loading: 'loading',
  locked: 'locked',
  ready: 'ready',
  music: 'music',
} as const

type KnownViewProps = {
  [KNOWN_VIEW_KEYS.loading]: LoadingProps
  [KNOWN_VIEW_KEYS.locked]: LockedLibraryProps
  [KNOWN_VIEW_KEYS.ready]: ReadyLibraryProps
  [KNOWN_VIEW_KEYS.music]: ReadyMusicProps
}

const KNOWN_VIEWS = {
  [KNOWN_VIEW_KEYS.loading]: Loading,
  [KNOWN_VIEW_KEYS.locked]: LockedLibrary,
  [KNOWN_VIEW_KEYS.ready]: ReadyLibrary,
  [KNOWN_VIEW_KEYS.music]: ReadyMusic,
} as const satisfies ViewsOf<KnownViewProps>

type KnownLibraryProps = Omit<ServerLibraryProps, 'id'> & {
  library: LibraryRecord
  // Where the library stands with the PIN, once it is known.
  lock: LibraryLock
  onBack: () => void
}

/**
 * A known library's view: the lock in place of its pages while it is shut here, the mark while
 * the server has yet to say, and its pages, a music library's its own, once it is open.
 */
const knownLibraryViewOf = ({
  library,
  lock,
  session,
  asked,
  askedPage,
  onBack,
}: KnownLibraryProps): ViewOf<KnownViewProps> => {
  switch (lock.state) {
    case LIBRARY_LOCK_STATES.shut:
      return {
        key: KNOWN_VIEW_KEYS.locked,
        props: { session, library, canUnlock: lock.canUnlock },
      }
    case LIBRARY_LOCK_STATES.checking:
      return { key: KNOWN_VIEW_KEYS.loading, props: { label: LIBRARY_COPY.opening, onBack } }
    case LIBRARY_LOCK_STATES.open: {
      const props = { asked, library, session }
      return isMusicLibrary(library)
        ? { key: KNOWN_VIEW_KEYS.music, props }
        : { key: KNOWN_VIEW_KEYS.ready, props: { ...props, askedPage } }
    }
    default: {
      const unknown: never = lock
      return unknown
    }
  }
}

const KnownLibrary = (props: KnownLibraryProps) => (
  <KeyedView<KnownViewProps> view={knownLibraryViewOf(props)} views={KNOWN_VIEWS} />
)

const LIBRARY_PAGE_VIEWS = {
  [ROUTE_VIEW_KEYS.notice]: LibraryNotice,
  [ROUTE_VIEW_KEYS.loading]: Loading,
  [ROUTE_VIEW_KEYS.ready]: KnownLibrary,
} as const satisfies ViewsOf<RouteViewProps<KnownLibraryProps>>

const ServerLibrary = ({ session, id, asked, askedPage }: ServerLibraryProps) => {
  const goBack = useGoBack()
  const queryClient = useQueryClient()
  const { queries } = session
  // The libraries Home read already hold this one, so the page opens on that while it is read.
  const library = useQuery({
    ...queries.libraryQuery(id),
    placeholderData: () =>
      (queryClient.getQueryData(queries.librariesQuery.queryKey) ?? []).find(
        (entry) => entry.id === id,
      ),
  })
  // The lock is asked for only when the library is locked, as the web's `useLibraryLock` does.
  const isLocked = library.data?.settings.locked ?? false
  const lock = useQuery({ ...queries.lockQuery, enabled: isLocked })
  const view = queryViewOf({
    page: routeState({ id, query: library }),
    copy: LIBRARY_COPY,
    onBack: goBack,
    ready: (known) => ({
      library: known,
      lock: lockState({ isLocked, lock: lock.data }),
      session,
      asked,
      askedPage,
      onBack: goBack,
    }),
  })
  return <KeyedView<RouteViewProps<KnownLibraryProps>> view={view} views={LIBRARY_PAGE_VIEWS} />
}

/**
 * `/library/[id]`: a library's videos or shows, searched, sorted, laid out and grouped as this
 * device last left it, in the ways its type allows, with the web's jump strip, beside what is in
 * progress, its favourites, its downloads, its studios and what was recently finished there. A card
 * opens its item. `?q=` opens it on a search, as a search through every library hands one over, and
 * `?page=` on one of its pages, as the ways off a studio's page do.
 */
export const Library = () => {
  const params = useLocalSearchParams()
  const id = routeIdOf(params[APP_ROUTE_PARAMS.id])
  const query = params[APP_ROUTE_PARAMS.query]
  const asked = isString(query) ? query : ''
  const page = params[APP_ROUTE_PARAMS.page]
  const askedPage = isLibraryPage(page) ? page : null
  return (
    <ServerScreen>
      {({ session }) => (
        <ServerLibrary asked={asked} askedPage={askedPage} id={id} session={session} />
      )}
    </ServerScreen>
  )
}
