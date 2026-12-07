import {
  type Library as LibraryRecord,
  type LibraryKind,
  type LibrarySettings,
  type MediaItem,
  type PosterEntry,
  LIBRARY_VIEWS,
  LISTING_PAGE,
  MEDIA_SORTS,
  ROUTE_STATES,
  type RouteQuery,
  emptyListingMessage,
  isScanning,
  isString,
  libraryIconOf,
  listsShows,
  plural,
  routeIdOf,
  routeState,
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

import { MusicPages } from '@/music/MusicPages'
import { hasSagas } from '@/queries/sagaCards'
import { FavouritesGrid, FinishedGrid, type MarksGridProps } from '@/screens/LibraryMarks'
import { SagasGrid, type SagasGridProps } from '@/screens/LibrarySagas'
import type { ShelfCard } from '@/queries/cards'
import { showArtIdsOf } from '@/queries/showArt'
import { useShowArts } from '@/queries/useShowArts'
import { continueSectionsOf, librarySectionsOf } from '@/queries/libraryGrid'
import { type AppQueries, useAppQueries } from '@/queries/useAppQueries'
import { usePictures } from '@/queries/usePictures'
import { Grid, Loading, SearchField } from '@/layouts'
import { APP_ROUTE_PARAMS, hrefOf } from '@/routes'
import { LIBRARY_COPY } from '@/screens/copy'
import { LibraryToolbar, ShuffleButton } from '@/screens/LibraryToolbar'
import { LockedLibrary, type LockedLibraryProps } from '@/screens/LockedLibrary'
import {
  type MainPage,
  type PageFrame,
  type PageTab,
  PageTools,
  pageTabsOf,
} from '@/screens/PageTools'
import {
  type LoadingProps,
  type PageNotice,
  loadingNotice,
  wordsNotice,
} from '@/layouts/loadingKit'
import { useGoBack } from '@/layouts/useGoBack'
import { useLibraryListing } from '@/screens/useLibraryListing'
import { dealSeed, useLibraryView } from '@/screens/useLibraryView'
import { APP_ICONS } from '@/theme/icons'

/**
 * A library's pages, the web's tabs: all of it, its listing sorted, laid out and searched, what
 * is being watched in it, for picking up where one left off, its favourites, in a movie library
 * its sagas, and what was finished in it most recently.
 */
const LIBRARY_PAGES = {
  library: 'library',
  continue: 'continue',
  favourites: 'favourites',
  sagas: 'sagas',
  finished: 'finished',
} as const

type LibraryPage = (typeof LIBRARY_PAGES)[keyof typeof LIBRARY_PAGES]

// What each page's button says and draws: the web's names for its tabs.
const PAGE_TABS = {
  [LIBRARY_PAGES.library]: { name: LIBRARY_COPY.all, icon: APP_ICONS.grid },
  [LIBRARY_PAGES.continue]: { name: LIBRARY_COPY.inProgressPage, icon: APP_ICONS.history },
  [LIBRARY_PAGES.favourites]: { name: LIBRARY_COPY.favourites, icon: APP_ICONS.heart },
  [LIBRARY_PAGES.sagas]: { name: LIBRARY_COPY.sagas, icon: APP_ICONS.covers },
  [LIBRARY_PAGES.finished]: { name: LIBRARY_COPY.finishedPage, icon: APP_ICONS.check },
} as const satisfies Record<LibraryPage, PageTab>

// A library's main pages, each under an iPad's name for its tab, in the order the tabs stand.
const MAIN_PAGES = [
  { page: LIBRARY_PAGES.continue, label: LIBRARY_COPY.tabs.continue },
  { page: LIBRARY_PAGES.library, label: LIBRARY_COPY.tabs.browse },
  { page: LIBRARY_PAGES.favourites, label: LIBRARY_COPY.tabs.favourites },
] as const satisfies readonly MainPage<LibraryPage>[]

// The pages a library has, in the order the web's tabs stand: Sagas only where files are matched to movies.
const pagesOf = (kind: LibraryKind): LibraryPage[] =>
  Object.values(LIBRARY_PAGES).filter((page) => page !== LIBRARY_PAGES.sagas || hasSagas(kind))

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
  // A TV library's files no show was found for, which its shuffle deals from with its shows.
  unmatched: readonly MediaItem[]
}

/**
 * What a library's Shuffle deals from, read as it is pressed and never before: the most a page
 * holds, drawn at random from the whole searched listing by a fresh deal, never the first by
 * name. A TV library deals each show's next episode and its unmatched files, as before.
 */
const shuffleChoicesOf =
  ({ api, library, settings, search, unmatched }: ShuffleChoicesOfProps) =>
  async (): Promise<readonly MediaItem[]> => {
    const page = {
      libraryId: library.id,
      search,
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

type ContinueGridProps = {
  session: AppQueries
  library: LibraryRecord
  entries: readonly PosterEntry[]
  frame: LibraryFrame
}

/**
 * A library's In progress page: its videos with a saved spot, most recently watched
 * first, wide as Home's shelf draws them, under the library's name and the way to its listing.
 */
const ContinueGrid = ({ session, library, entries, frame }: ContinueGridProps) => {
  const { server, api, queries } = session
  const router = useRouter()
  const goBack = useGoBack()
  const pictures = usePictures({ server, api })
  // Only the cards on or near the screen wear their show's art, so only theirs is read.
  const [reached, setReached] = useState(0)
  const arts = useShowArts({ queries, ids: showArtIdsOf(entries.slice(0, reached)), pictures })
  const sections = pictures === null ? [] : continueSectionsOf({ entries, arts, ...pictures })
  return (
    <Grid
      icon={libraryIconOf(library.settings)}
      jump={null}
      line={plural({ n: entries.length, ...LIBRARY_COPY.inProgress })}
      notice={entries.length === 0 ? wordsNotice(LIBRARY_COPY.nothingInProgress) : null}
      onBack={goBack}
      onCardsReached={setReached}
      onOpen={({ target }) => router.push(hrefOf(target))}
      search={null}
      sections={sections}
      tabs={pageTabsOf(frame)}
      title={library.name}
      toolbar={
        <PageTools frame={frame}>
          <ShuffleButton
            choicesOf={async () => entries.map((entry) => entry.media)}
            library={library}
          />
        </PageTools>
      }
      view={LIBRARY_VIEWS.grid}
    />
  )
}

type LibraryGridProps = {
  session: AppQueries
  library: LibraryRecord
  asked: string
  frame: LibraryFrame
}

/**
 * A library once it is known: its cards, laid out as this device last left it, of those its
 * search finds. The search starts on the one it was opened with.
 */
const LibraryGrid = ({ session, library, asked, frame }: LibraryGridProps) => {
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
    seed: view.seed,
    shown,
  })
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
    if (empty !== null) return wordsNotice(empty)
    if (sections.length > 0) return null
    return loadingNotice(
      listsShows(settings.kind) ? LIBRARY_COPY.gathering.shows : LIBRARY_COPY.gathering.videos,
    )
  })()

  const open = ({ target }: ShelfCard) => router.push(hrefOf(target))

  return (
    <Grid
      icon={libraryIconOf(library.settings)}
      jump={empty === null ? jump : null}
      line={lineOf({ settings, library, entries })}
      notice={notice}
      onBack={goBack}
      onCardsShown={setShown}
      onOpen={open}
      search={<SearchField label={LIBRARY_COPY.search(library.name)} search={search} />}
      sections={sections}
      tabs={pageTabsOf(frame)}
      title={library.name}
      toolbar={
        <PageTools frame={frame}>
          <ShuffleButton
            choicesOf={shuffleChoicesOf({
              api,
              library,
              settings,
              search: search.query,
              unmatched,
            })}
            library={library}
          />
          <LibraryToolbar onChange={view.change} settings={settings} />
        </PageTools>
      }
      view={settings.view}
    />
  )
}

type LibraryPagesProps = {
  session: AppQueries
  library: LibraryRecord
  asked: string
}

// What a library's pages draw: the mark while its videos in progress are read, then a page.
const LIBRARY_PAGES_VIEW_KEYS = { loading: 'loading', ...LIBRARY_PAGES } as const

type LibraryPagesViewProps = {
  [LIBRARY_PAGES_VIEW_KEYS.loading]: LoadingProps
  [LIBRARY_PAGES_VIEW_KEYS.continue]: ContinueGridProps
  [LIBRARY_PAGES_VIEW_KEYS.library]: LibraryGridProps
  [LIBRARY_PAGES_VIEW_KEYS.sagas]: SagasGridProps<LibraryPage>
  [LIBRARY_PAGES_VIEW_KEYS.favourites]: MarksGridProps<LibraryPage>
  [LIBRARY_PAGES_VIEW_KEYS.finished]: MarksGridProps<LibraryPage>
}

const LIBRARY_PAGES_VIEWS = {
  [LIBRARY_PAGES_VIEW_KEYS.loading]: Loading,
  [LIBRARY_PAGES_VIEW_KEYS.continue]: ContinueGrid,
  [LIBRARY_PAGES_VIEW_KEYS.library]: LibraryGrid,
  [LIBRARY_PAGES_VIEW_KEYS.sagas]: SagasGrid,
  [LIBRARY_PAGES_VIEW_KEYS.favourites]: FavouritesGrid,
  [LIBRARY_PAGES_VIEW_KEYS.finished]: FinishedGrid,
} as const satisfies ViewsOf<LibraryPagesViewProps>

type LibraryPagesViewOfProps = LibraryPagesProps & {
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
  ...shown
}: LibraryPagesViewOfProps): ViewOf<LibraryPagesViewProps> => {
  if (isWaiting) {
    return { key: LIBRARY_PAGES_VIEW_KEYS.loading, props: { label: LIBRARY_COPY.opening, onBack } }
  }
  switch (frame.page) {
    case LIBRARY_PAGES.continue:
      return { key: LIBRARY_PAGES_VIEW_KEYS.continue, props: { ...shown, entries, frame } }
    case LIBRARY_PAGES.library:
      return { key: LIBRARY_PAGES_VIEW_KEYS.library, props: { ...shown, frame } }
    case LIBRARY_PAGES.sagas:
      return {
        key: LIBRARY_PAGES_VIEW_KEYS.sagas,
        props: { session: shown.session, library: shown.library, frame },
      }
    case LIBRARY_PAGES.favourites:
      return {
        key: LIBRARY_PAGES_VIEW_KEYS.favourites,
        props: { session: shown.session, library: shown.library, frame },
      }
    case LIBRARY_PAGES.finished:
      return {
        key: LIBRARY_PAGES_VIEW_KEYS.finished,
        props: { session: shown.session, library: shown.library, frame },
      }
    default: {
      const unknown: never = frame.page
      return unknown
    }
  }
}

/**
 * A library's pages, the web's tabs: All, In progress, Favourites, in a movie library its Sagas,
 * and Finished, with a press to each of the others. It opens on In progress while
 * anything in it is in progress, so a show is picked up in one press, and on All otherwise; a
 * search handed over opens All too.
 */
const LibraryPages = (props: LibraryPagesProps) => {
  const goBack = useGoBack()
  const inProgress = useQuery(props.session.queries.inProgressQuery(props.library.id))
  const [chosen, setChosen] = useState<LibraryPage | null>(null)
  const entries = inProgress.data ?? null
  const isContinuing = props.asked === '' && entries !== null && entries.length > 0
  const page = chosen ?? (isContinuing ? LIBRARY_PAGES.continue : LIBRARY_PAGES.library)
  const view = libraryPagesViewOf({
    ...props,
    frame: {
      page,
      pages: pagesOf(props.library.settings.kind),
      tabs: PAGE_TABS,
      mainPages: MAIN_PAGES,
      onChange: setChosen,
      library: props.library,
      api: props.session.api,
    },
    isWaiting: entries === null && inProgress.isPending && chosen === null,
    entries: entries ?? [],
    onBack: goBack,
  })
  return <KeyedView<LibraryPagesViewProps> view={view} views={LIBRARY_PAGES_VIEWS} />
}

type LibraryNoticeProps = { notice: string }

// The grid's frame with only a line in it: when the library is not there or could not be read.
const LibraryNotice = ({ notice }: LibraryNoticeProps) => {
  const goBack = useGoBack()
  return (
    <Grid
      icon={null}
      jump={null}
      line={null}
      notice={wordsNotice(notice)}
      onBack={goBack}
      onOpen={() => undefined}
      search={null}
      sections={[]}
      title={LIBRARY_COPY.library}
      toolbar={null}
      view={LIBRARY_VIEWS.grid}
    />
  )
}

type ServerLibraryProps = {
  session: AppQueries
  id: number | null
  asked: string
}

type ReadyLibraryProps = LibraryPagesProps

// A library of videos once it is known, drawn afresh for each library.
const ReadyLibrary = (props: ReadyLibraryProps) => (
  <LibraryPages key={props.library.id} {...props} />
)

type ReadyMusicProps = LibraryPagesProps

// A music library once it is known, drawn afresh for each library.
const ReadyMusic = (props: ReadyMusicProps) => <MusicPages key={props.library.id} {...props} />

const LIBRARY_VIEW_KEYS = {
  notice: 'notice',
  loading: 'loading',
  locked: 'locked',
  ready: 'ready',
  music: 'music',
} as const

type LibraryViewProps = {
  [LIBRARY_VIEW_KEYS.notice]: LibraryNoticeProps
  [LIBRARY_VIEW_KEYS.loading]: LoadingProps
  [LIBRARY_VIEW_KEYS.locked]: LockedLibraryProps
  [LIBRARY_VIEW_KEYS.ready]: ReadyLibraryProps
  [LIBRARY_VIEW_KEYS.music]: ReadyMusicProps
}

const LIBRARY_PAGE_VIEWS = {
  [LIBRARY_VIEW_KEYS.notice]: LibraryNotice,
  [LIBRARY_VIEW_KEYS.loading]: Loading,
  [LIBRARY_VIEW_KEYS.locked]: LockedLibrary,
  [LIBRARY_VIEW_KEYS.ready]: ReadyLibrary,
  [LIBRARY_VIEW_KEYS.music]: ReadyMusic,
} as const satisfies ViewsOf<LibraryViewProps>

type LibraryViewOfProps = Omit<ServerLibraryProps, 'id'> & {
  page: RouteQuery<LibraryRecord>
  // Where the library stands with the PIN, once it is known.
  lock: LibraryLock
  onBack: () => void
}

type KnownLibraryViewOfProps = Omit<LibraryViewOfProps, 'page'> & { library: LibraryRecord }

/**
 * A known library's view: the lock in place of its pages while it is shut here, the mark while
 * the server has yet to say, and its pages, a music library's its own, once it is open.
 */
const knownLibraryViewOf = ({
  library,
  lock,
  session,
  asked,
  onBack,
}: KnownLibraryViewOfProps): ViewOf<LibraryViewProps> => {
  switch (lock.state) {
    case LIBRARY_LOCK_STATES.shut:
      return {
        key: LIBRARY_VIEW_KEYS.locked,
        props: { session, library, canUnlock: lock.canUnlock },
      }
    case LIBRARY_LOCK_STATES.checking:
      return { key: LIBRARY_VIEW_KEYS.loading, props: { label: LIBRARY_COPY.opening, onBack } }
    case LIBRARY_LOCK_STATES.open: {
      const props = { asked, library, session }
      return isMusicLibrary(library)
        ? { key: LIBRARY_VIEW_KEYS.music, props }
        : { key: LIBRARY_VIEW_KEYS.ready, props }
    }
    default: {
      const unknown: never = lock
      return unknown
    }
  }
}

const noticeView = (notice: string): ViewOf<LibraryViewProps> => ({
  key: LIBRARY_VIEW_KEYS.notice,
  props: { notice },
})

const libraryViewOf = ({
  page,
  lock,
  session,
  asked,
  onBack,
}: LibraryViewOfProps): ViewOf<LibraryViewProps> => {
  switch (page.state) {
    case ROUTE_STATES.missing:
      return noticeView(LIBRARY_COPY.missing)
    case ROUTE_STATES.error:
      return noticeView(page.message)
    case ROUTE_STATES.loading:
      return { key: LIBRARY_VIEW_KEYS.loading, props: { label: LIBRARY_COPY.opening, onBack } }
    case ROUTE_STATES.ready:
      return knownLibraryViewOf({ library: page.data, lock, session, asked, onBack })
    default: {
      const unknown: never = page
      return unknown
    }
  }
}

const ServerLibrary = ({ session, id, asked }: ServerLibraryProps) => {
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
  const view = libraryViewOf({
    page: routeState({ id, query: library }),
    lock: lockState({ isLocked, lock: lock.data }),
    session,
    asked,
    onBack: goBack,
  })
  return <KeyedView<LibraryViewProps> view={view} views={LIBRARY_PAGE_VIEWS} />
}

/**
 * `/library/[id]`: a library's videos or shows, searched, sorted, laid out and grouped as this
 * device last left it, in the ways its type allows, with the web's jump strip, beside what is
 * in progress, its favourites and what was recently finished there. A card opens its item. `?q=` opens it on a search, as a search through every library hands one over.
 */
export const Library = () => {
  const params = useLocalSearchParams()
  const id = routeIdOf(params[APP_ROUTE_PARAMS.id])
  const query = params[APP_ROUTE_PARAMS.query]
  const session = useAppQueries()
  return (
    session !== null && (
      <ServerLibrary
        key={session.server.id}
        asked={isString(query) ? query : ''}
        id={id}
        session={session}
      />
    )
  )
}
