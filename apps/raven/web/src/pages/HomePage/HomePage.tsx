import { type UseQueryResult, keepPreviousData, useQuery } from '@tanstack/react-query'
import {
  HOME_ROW_TYPES,
  HOME_SHELF_TYPES,
  type HomeRow,
  type HomeShelf,
  ITEM_TYPES,
  type Library,
  type MediaItem,
  RATING_SOURCES,
  SHELF_MUSIC_SORTS,
  SHELF_ORDER_COPY,
  SHELF_TOGGLE_COPY,
  matchTypeFor,
  homeLibrariesOf,
  searchedPeopleOf,
  shelfOrderOf,
  withLibraries,
  libraryPath,
} from '@raven/core'
import { type ComponentType, type ReactNode, useId } from 'react'
import { useSearchParams } from 'react-router-dom'
import { BUTTON_TONES, Button, SHELF_ORDER_ICONS } from '@raven/ui'
import { KeyedView, type ViewOf, type ViewsOf, isSearchRead } from '@raven/ui/headless'
import { AlbumCard } from '@/components/AlbumGrid/AlbumGrid'
import { BackButton } from '@/components/BackButton/BackButton'
import { MediaCard } from '@/components/MediaCard/MediaCard'
import { PosterCard } from '@/components/PosterCard/PosterCard'
import { SectionHeading } from '@/components/SectionHeading/SectionHeading'
import { ShowCard } from '@/components/ShowCard/ShowCard'
import { useDateFormat } from '@/lib/accountPreferences'
import { usePinnedHere } from '@/lib/pins'
import { useCanManage } from '@/lib/management'
import { POSTER_SIZES } from '@/lib/posters'
import {
  heroQuery,
  homeInProgressQuery,
  homeSearchQuery,
  homeRowQuery,
  peopleSearchQuery,
  librariesQuery,
} from '@/lib/queries'
import { NEAR_SCREEN, useSeenOnScreen } from '@/lib/useOnScreen'
import { useShelfOrders } from '@/stores/shelfOrders'
import { ContinueWatching } from '@/pages/HomePage/ContinueWatching'
import { HOME_COPY } from '@/pages/HomePage/copy'
import { HomeHero } from '@/pages/HomePage/HomeHero'
import {
  ContinueSkeleton,
  HeroSkeleton,
  SearchSkeleton,
  ShelfSkeleton,
} from '@/pages/HomePage/HomeSkeleton'
import { featuredOf } from '@/pages/HomePage/featured'
import styles from '@/pages/HomePage/HomePage.module.scss'
import frames from '@/pages/HomePage/HomeFrames.module.scss'
import { NotAvailableResults } from '@/pages/HomePage/NotAvailableResults'
import { PeopleResults } from '@/pages/HomePage/PeopleResults'
import { Shelf, ShelfHeadingLink } from '@/pages/HomePage/Shelf'
import { PageTitle } from '@/components/PageTitle/PageTitle'
import { COMMON_COPY } from '@/lib/copy'
import { HomeBinge } from '@/pages/BingePage/BingePage'
import { PAGE_PARAMS, librarySearchPath } from '@/lib/appPaths'
import { CARD_PICTURES, type CardPicture } from '@/lib/cardPictures'
import { Alert } from '@/components/Alert/Alert'

// Every Home shelf scores alike, whatever each library shows on its own page; `pickScore` falls back to TMDB.
const HOME_RATINGS_SOURCE = RATING_SOURCES.metacritic

type ShelfCardProps = {
  media: MediaItem
  matchType: ReturnType<typeof matchTypeFor>
}

type PosterShelfCardProps = ShelfCardProps

const PosterShelfCard = ({ media, matchType }: PosterShelfCardProps) => (
  <PosterCard
    media={media}
    matchType={matchType}
    sizes={POSTER_SIZES.row}
    ratingsSource={HOME_RATINGS_SOURCE}
  />
)

type FrameShelfCardProps = ShelfCardProps

const FrameShelfCard = ({ media, matchType }: FrameShelfCardProps) => (
  <MediaCard media={media} matchType={matchType} ratingsSource={HOME_RATINGS_SOURCE} />
)

const SHELF_CARDS = {
  [CARD_PICTURES.poster]: PosterShelfCard,
  [CARD_PICTURES.frame]: FrameShelfCard,
} as const satisfies Record<CardPicture, ComponentType<ShelfCardProps>>

type ShelfContentProps = {
  title: ReactNode
  aside: ReactNode
  matchType: ReturnType<typeof matchTypeFor>
}

type ShowsShelfProps = ShelfContentProps & {
  shelf: Extract<HomeShelf, { type: typeof HOME_SHELF_TYPES.shows }>
}

const ShowsShelf = ({ title, aside, shelf }: ShowsShelfProps) => (
  <Shelf
    title={title}
    aside={aside}
    items={shelf.shows}
    renderCard={(entry) => (
      <ShowCard
        key={entry.show.id}
        entry={entry}
        ratingsSource={HOME_RATINGS_SOURCE}
        sizes={POSTER_SIZES.row}
      />
    )}
  />
)

type MediaShelfProps = ShelfContentProps & {
  shelf: Extract<HomeShelf, { type: typeof HOME_SHELF_TYPES.media }>
}

const MediaShelf = ({ title, aside, matchType, shelf }: MediaShelfProps) => {
  const Card =
    SHELF_CARDS[matchType === ITEM_TYPES.movie ? CARD_PICTURES.poster : CARD_PICTURES.frame]
  return (
    <Shelf
      title={title}
      aside={aside}
      items={shelf.media}
      renderCard={(media) => <Card key={media.id} media={media} matchType={matchType} />}
    />
  )
}

type AlbumsShelfProps = ShelfContentProps & {
  shelf: Extract<HomeRow, { type: typeof HOME_ROW_TYPES.albums }>
}

// A music library's row: its newest arrivals or releases first, one cover each.
const AlbumsShelf = ({ title, aside, shelf }: AlbumsShelfProps) => {
  const format = useDateFormat()
  const order = useShelfOrders(({ orders }) => shelfOrderOf({ orders, libraryId: shelf.libraryId }))
  return (
    <Shelf
      title={title}
      aside={aside}
      items={shelf.albums}
      renderCard={(album) => (
        <AlbumCard key={album.id} album={album} sort={SHELF_MUSIC_SORTS[order]} format={format} />
      )}
    />
  )
}

type LibraryShelfViewProps = {
  [HOME_ROW_TYPES.shows]: ShowsShelfProps
  [HOME_ROW_TYPES.media]: MediaShelfProps
  [HOME_ROW_TYPES.albums]: AlbumsShelfProps
}

const LIBRARY_SHELVES = {
  [HOME_ROW_TYPES.shows]: ShowsShelf,
  [HOME_ROW_TYPES.media]: MediaShelf,
  [HOME_ROW_TYPES.albums]: AlbumsShelf,
} as const satisfies ViewsOf<LibraryShelfViewProps>

type LibraryShelfViewOfProps = ShelfContentProps & { shelf: HomeRow }

// The row's view for its type of shelf.
const libraryShelfViewOf = ({
  shelf,
  ...content
}: LibraryShelfViewOfProps): ViewOf<LibraryShelfViewProps> => {
  switch (shelf.type) {
    case HOME_SHELF_TYPES.shows:
      return { key: HOME_SHELF_TYPES.shows, props: { ...content, shelf } }
    case HOME_SHELF_TYPES.media:
      return { key: HOME_SHELF_TYPES.media, props: { ...content, shelf } }
    case HOME_ROW_TYPES.albums:
      return { key: HOME_ROW_TYPES.albums, props: { ...content, shelf } }
    default: {
      const unknown: never = shelf
      return unknown
    }
  }
}

type LibraryShelfProps = {
  shelf: HomeRow
  library: Library
  query?: string
  // The order toggle at the heading's right, on Home's shelves; a search's rows have none.
  aside?: ReactNode
}

/**
 * A library's row, laid out as the library lays it out: posters, shows,
 * frame grabs or album covers. Its heading opens the library, on `query` when the row is
 * what a search found, so the library lists every match.
 */
const LibraryShelf = ({ shelf, library, query = '', aside = null }: LibraryShelfProps) => {
  const matchType = matchTypeFor(library.settings.kind)
  const to = librarySearchPath({ libraryId: library.id, query })
  const title = <ShelfHeadingLink to={to}>{library.name}</ShelfHeadingLink>
  return (
    <KeyedView<LibraryShelfViewProps>
      views={LIBRARY_SHELVES}
      view={libraryShelfViewOf({ shelf, title, aside, matchType })}
    />
  )
}

type ShelfOrderToggleProps = { library: Library }

/**
 * A library shelf's order on Home, Recently added or Newly released, as a button that turns it
 * to the other; the choice is kept on this browser.
 */
const ShelfOrderToggle = ({ library }: ShelfOrderToggleProps) => {
  const order = useShelfOrders(({ orders }) => shelfOrderOf({ orders, libraryId: library.id }))
  const turn = useShelfOrders((state) => state.turn)
  return (
    <Button
      tone={BUTTON_TONES.ghost}
      icon={SHELF_ORDER_ICONS[order]}
      aria-label={SHELF_TOGGLE_COPY.label({ name: library.name, order })}
      onClick={() => turn({ libraryId: library.id })}
    >
      {SHELF_ORDER_COPY[order]}
    </Button>
  )
}

// Where a row's read is: on its way, failed, or answered.
const ROW_STATES = { pending: 'pending', failed: 'failed', ready: 'ready' } as const

type RowRead = Pick<UseQueryResult<HomeRow>, 'data' | 'isError' | 'error'>

type RowFrameProps = { title: ReactNode; aside: ReactNode }

const PendingRow = ({ title, aside }: RowFrameProps) => (
  <ShelfSkeleton title={title} aside={aside} />
)

type FailedRowProps = RowFrameProps & { message: string }

const FailedRow = ({ title, aside, message }: FailedRowProps) => {
  const id = useId()
  return (
    <section className={frames.section} aria-labelledby={id}>
      <SectionHeading id={id} aside={aside}>
        {title}
      </SectionHeading>
      <Alert className={styles.message}>{message}</Alert>
    </section>
  )
}

type ReadyRowProps = { library: Library; aside: ReactNode; shelf: HomeRow }

const ReadyRow = ({ library, aside, shelf }: ReadyRowProps) => (
  <LibraryShelf shelf={shelf} library={library} aside={aside} />
)

type RowViewProps = {
  [ROW_STATES.pending]: RowFrameProps
  [ROW_STATES.failed]: FailedRowProps
  [ROW_STATES.ready]: ReadyRowProps
}

const ROW_VIEWS = {
  [ROW_STATES.pending]: PendingRow,
  [ROW_STATES.failed]: FailedRow,
  [ROW_STATES.ready]: ReadyRow,
} as const satisfies ViewsOf<RowViewProps>

type RowViewOfProps = RowFrameProps & { library: Library; read: RowRead }

// What a row draws for its read; a row that once had its shelf keeps drawing it through a refetch.
const rowViewOf = ({ library, title, aside, read }: RowViewOfProps): ViewOf<RowViewProps> => {
  if (read.data !== undefined)
    return { key: ROW_STATES.ready, props: { library, aside, shelf: read.data } }
  if (read.isError)
    return { key: ROW_STATES.failed, props: { title, aside, message: read.error?.message ?? '' } }
  return { key: ROW_STATES.pending, props: { title, aside } }
}

type LibraryRowProps = { library: Library }

/**
 * A library's row on Home, which asks the server for its row only once it comes within a screen
 * of being seen, so opening Home reads what is at its top and nothing below it. Turned to its
 * other order, it keeps its cards until the other order's are read.
 */
const LibraryRow = ({ library }: LibraryRowProps) => {
  const { ref, hasBeenNear } = useSeenOnScreen(NEAR_SCREEN)
  const order = useShelfOrders(({ orders }) => shelfOrderOf({ orders, libraryId: library.id }))
  const read = useQuery({
    ...homeRowQuery({ libraryId: library.id, order }),
    enabled: hasBeenNear,
    placeholderData: keepPreviousData,
  })
  return (
    <div ref={ref} className={frames.lazyRow}>
      <KeyedView<RowViewProps>
        views={ROW_VIEWS}
        view={rowViewOf({
          library,
          title: <ShelfHeadingLink to={libraryPath(library.id)}>{library.name}</ShelfHeadingLink>,
          aside: <ShelfOrderToggle library={library} />,
          read,
        })}
      />
    </div>
  )
}

const HOME_VIEWS = { search: 'search', shelves: 'shelves' } as const
type HomeView = (typeof HOME_VIEWS)[keyof typeof HOME_VIEWS]

type HomeBodyProps = {
  query: string
  libraries: Library[]
  areLibrariesPending: boolean
}

type SearchResultsProps = HomeBodyProps

/**
 * What a search from home found: a row for each library holding a match, in
 * the side menu's order, then the people whose names match and their titles.
 * It says nothing matches only once both searches found nothing; a search for
 * people that fails leaves the libraries' to speak alone.
 */
const SearchResults = ({ query, libraries }: SearchResultsProps) => {
  const results = useQuery(homeSearchQuery(query))
  const people = useQuery(peopleSearchQuery(query))
  const shelves = withLibraries({ shelves: results.data ?? [], libraries })
  const found = searchedPeopleOf(people.data)
  const isBare =
    isSearchRead({ titles: results, people }) && shelves.length === 0 && found.length === 0
  return (
    <section
      className={frames.sections}
      aria-label={HOME_COPY.searchResultsFor(query)}
      aria-busy={results.isFetching || people.isFetching}
    >
      {results.isError && <Alert className={styles.message}>{results.error.message}</Alert>}
      {results.isPending && <SearchSkeleton />}
      {isBare && <p className={styles.message}>{HOME_COPY.noMatches(query)}</p>}
      {shelves.map(({ shelf, library }) => (
        <LibraryShelf key={library.id} shelf={shelf} library={library} query={query} />
      ))}
      <PeopleResults people={found} />
      <NotAvailableResults query={query} />
    </section>
  )
}

type ShelvesProps = HomeBodyProps

/**
 * Binge first, then the hero's titles in turn, then what is being watched, then each pinned
 * library's newest arrivals, or its newest releases where its shelf is turned to them. The top
 * three are read as the page opens; each library's row waits until it nears the screen.
 */
const Shelves = ({ libraries, areLibrariesPending }: ShelvesProps) => {
  const hero = useQuery(heroQuery)
  const inProgress = useQuery(homeInProgressQuery)
  const pinnedHere = usePinnedHere()
  const canPin = useCanManage()
  const rows = homeLibrariesOf({ libraries, pinnedHere })
  const featured = featuredOf({ hero: hero.data ?? [], libraries })
  const entries = inProgress.data ?? []
  const isBare =
    inProgress.isSuccess && entries.length === 0 && !areLibrariesPending && rows.length === 0

  return (
    <div className={frames.slots}>
      <div className={frames.slot1}>
        <HomeBinge />
      </div>
      <div className={frames.slot2}>
        {(hero.isPending || areLibrariesPending) && <HeroSkeleton />}
        {featured.length > 0 && <HomeHero featured={featured} />}
      </div>
      <div className={frames.slot3}>
        {inProgress.isPending && <ContinueSkeleton />}
        {inProgress.isError && <Alert className={styles.message}>{inProgress.error.message}</Alert>}
        {entries.length > 0 && <ContinueWatching entries={entries} />}
      </div>
      <div className={frames.slot4}>
        {isBare && (
          <p className={styles.message}>{canPin ? HOME_COPY.bare : HOME_COPY.bareForMembers}</p>
        )}
        {rows.map((library) => (
          <LibraryRow key={library.id} library={library} />
        ))}
      </div>
    </div>
  )
}

const HOME_BODIES = {
  [HOME_VIEWS.search]: SearchResults,
  [HOME_VIEWS.shelves]: Shelves,
} as const satisfies Record<HomeView, ComponentType<HomeBodyProps>>

/**
 * `/`: the hero's titles, picked by the admin or the newest releases, taking turns, then what
 * is being watched, as wide tiles, then a row for each library the account
 * pinned on this server (every library's while it pinned none here) with
 * its fifty newest arrivals, or its newest releases once its heading's toggle
 * turns it to them, each row scrolling on its own, in the side menu's order. A search from the shell's bar, which rides in the address as
 * `?q=`, shows what it found in place of all of it. A locked library never
 * shows on it, PIN or not.
 */
export const HomePage = () => {
  const titleId = useId()
  const [address] = useSearchParams()
  const query = (address.get(PAGE_PARAMS.search) ?? '').trim()
  const libraries = useQuery(librariesQuery)
  const known = libraries.data ?? []
  const Body = HOME_BODIES[query ? HOME_VIEWS.search : HOME_VIEWS.shelves]

  return (
    <section className={styles.page} aria-labelledby={titleId}>
      <header className={styles.header}>
        <BackButton fallback={null} className={styles.back} />
        <PageTitle id={titleId} icon="home" className={styles.title}>
          {COMMON_COPY.home}
        </PageTitle>
      </header>

      <Body query={query} libraries={known} areLibrariesPending={libraries.isPending} />
    </section>
  )
}
