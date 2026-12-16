import {
  REQUESTS_COPY,
  REQUESTS_PAGES,
  REQUESTS_SHELF_ORDER,
  type RequestsListPage,
  type RequestsPage,
  UPCOMING_SHELF_SIZES,
  UPCOMING_SHELVES,
  type Upcoming,
  type UpcomingShelf,
  type UpcomingTitle,
  requestsOn,
  shelfTitlesOf,
  REQUESTS_SHELF_KINDS,
} from '@raven/core'
import { Icon } from '@raven/ui'
import { useQuery } from '@tanstack/react-query'
import { type ComponentType, useId } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { HOME } from '@/components/BackButton/BackButton'
import { SectionHeading } from '@/components/SectionHeading/SectionHeading'
import { Loading, SkeletonCards } from '@/components/Skeleton/Skeleton'
import { Tabs } from '@/components/Tabs/Tabs'
import { TmdbCredit } from '@/components/TmdbCredit/TmdbCredit'
import { useCanManage } from '@/lib/management'
import { NotAuthorized } from '@/components/NotAuthorized/NotAuthorized'
import { everyonesRequestsQuery, requestsQuery, upcomingQuery } from '@/lib/queries'
import styles from '@/pages/ComingSoonPage/ComingSoonPage.module.scss'
import { REQUESTS_WEB_COPY } from '@/pages/ComingSoonPage/copy'
import { UpcomingCard } from '@/pages/ComingSoonPage/UpcomingCard'
import { APP_PATHS, comingSoonShelfPath } from '@/lib/appPaths'
import { CARD_PICTURES } from '@/lib/cardPictures'
import { handled } from '@/lib/handled'
import { EveryonesRequests } from '@/pages/ComingSoonPage/EveryonesRequests'
import { AddedRequests, PendingRequests } from '@/pages/ComingSoonPage/RequestsGrid'
import { Alert, ALERT_TONES } from '@/components/Alert/Alert'
import { MENU_PAGE_SPACINGS, MenuPage } from '@/components/MenuPage/MenuPage'

// How many rows of posters a shelf holds, however many fit across.
const SHELF_ROWS = { one: 'one', two: 'two' } as const

type ShelfRows = (typeof SHELF_ROWS)[keyof typeof SHELF_ROWS]

const ROW_CLASSES = {
  [SHELF_ROWS.one]: styles.oneRow,
  [SHELF_ROWS.two]: styles.twoRows,
} as const satisfies Record<ShelfRows, string | undefined>

// How many rows each shelf holds: two of movies and of TV shows, one of documentaries and of anime.
const SHELF_ROW_COUNTS = {
  [UPCOMING_SHELVES.movies]: SHELF_ROWS.two,
  [UPCOMING_SHELVES.shows]: SHELF_ROWS.two,
  [UPCOMING_SHELVES.documentaries]: SHELF_ROWS.one,
  [UPCOMING_SHELVES.anime]: SHELF_ROWS.one,
} as const satisfies Record<UpcomingShelf, ShelfRows>

type ShelfProps = {
  // Which of the server's shelves it shows, and whose own page its heading opens.
  name: UpcomingShelf
  // The shelf's titles; none while they are read.
  titles: readonly UpcomingTitle[] | undefined
}

/**
 * One shelf under its ruled heading, which opens the shelf's own page: its
 * posters in as many rows as `rows` says, cut off at the last whole row at
 * any width, stand-ins while it is read, or a line saying nothing is new or announced.
 */
const Shelf = ({ name, titles }: ShelfProps) => {
  const headingId = useId()
  const shelfClass = `${styles.shelf} ${ROW_CLASSES[SHELF_ROW_COUNTS[name]]}`
  return (
    <section className={styles.section} aria-labelledby={headingId}>
      <SectionHeading
        id={headingId}
        aside={
          <Link
            to={comingSoonShelfPath(name)}
            className={styles.seeAll}
            aria-label={REQUESTS_WEB_COPY.seeAllOf(REQUESTS_COPY.shelves[name])}
          >
            {REQUESTS_WEB_COPY.seeAll}
            <Icon name="next" size={14} />
          </Link>
        }
      >
        <Link to={comingSoonShelfPath(name)} className={styles.shelfLink}>
          {REQUESTS_COPY.shelves[name]}
        </Link>
      </SectionHeading>
      {titles === undefined && (
        <Loading label={REQUESTS_COPY.loading}>
          <ul className={shelfClass}>
            <SkeletonCards picture={CARD_PICTURES.poster} count={UPCOMING_SHELF_SIZES[name]} />
          </ul>
        </Loading>
      )}
      {(titles?.length ?? null) === 0 && <p className={styles.message}>{REQUESTS_COPY.empty}</p>}
      {!!titles?.length && (
        <ul className={shelfClass}>
          {titles.map((title) => (
            <UpcomingCard
              key={`${title.type}-${title.tmdbId}`}
              title={title}
              isKindShown={REQUESTS_SHELF_KINDS[name]}
            />
          ))}
        </ul>
      )}
    </section>
  )
}

type ShelfOfProps = { upcoming: Upcoming | undefined; shelf: UpcomingShelf }

// A shelf's titles once the shelves are read.
const shelfOf = ({ upcoming, shelf }: ShelfOfProps): readonly UpcomingTitle[] | undefined =>
  upcoming === undefined ? undefined : shelfTitlesOf({ upcoming, shelf })

/**
 * The Discover tab: the popular titles TMDB says are out lately or on their
 * way, the most popular first.
 * Two rows of movies, two of TV shows, then one row of documentaries and one
 * of anime, each of both kinds, each card a poster as a library shows them.
 */
const UpcomingShelves = () => {
  const upcoming = useQuery(upcomingQuery)
  return (
    <div className={styles.panel}>
      {upcoming.isError && <Alert tone={ALERT_TONES.muted}>{upcoming.error.message}</Alert>}
      {!upcoming.isError &&
        REQUESTS_SHELF_ORDER.map((shelf) => (
          <Shelf key={shelf} name={shelf} titles={shelfOf({ upcoming: upcoming.data, shelf })} />
        ))}
    </div>
  )
}

const MANAGE_STATES = { managing: 'managing', refused: 'refused' } as const

type ManageState = (typeof MANAGE_STATES)[keyof typeof MANAGE_STATES]

const EVERYONE_VIEWS = {
  [MANAGE_STATES.managing]: EveryonesRequests,
  [MANAGE_STATES.refused]: NotAuthorized,
} as const satisfies Record<ManageState, ComponentType>

// The All requests tab to whoever manages Raven; anyone else who opens its address is told whose it is, and the server is asked nothing.
const EveryonesPanel = () => {
  const View = EVERYONE_VIEWS[useCanManage() ? MANAGE_STATES.managing : MANAGE_STATES.refused]
  return <View />
}

const TAB_PANELS = {
  [REQUESTS_PAGES.discover]: UpcomingShelves,
  [REQUESTS_PAGES.pending]: PendingRequests,
  [REQUESTS_PAGES.added]: AddedRequests,
  [REQUESTS_PAGES.everyone]: EveryonesPanel,
} as const satisfies Record<RequestsPage, ComponentType>

// Where each tab lives, so a tab is a link that survives a reload.
const TAB_PATHS = {
  [REQUESTS_PAGES.discover]: APP_PATHS.comingSoon,
  [REQUESTS_PAGES.pending]: APP_PATHS.comingSoonPending,
  [REQUESTS_PAGES.added]: APP_PATHS.comingSoonAdded,
  [REQUESTS_PAGES.everyone]: APP_PATHS.comingSoonEveryone,
} as const satisfies Record<RequestsPage, string>

type ComingSoonPageProps = { tab: RequestsPage }

/**
 * `/coming-soon`, `/coming-soon/pending` and `/coming-soon/added`: three
 * tabs, each its own route. Discover is the popular titles TMDB says are
 * out lately or on their way; Pending is the caller's requests, and the titles the downloaders hold
 * already, that are still on their way, with how many requests are left
 * today; Added is those a library holds now or that have downloaded.
 * Whoever manages Raven has a fourth, All requests: every account's
 * requests and whose each was.
 */
export const ComingSoonPage = ({ tab }: ComingSoonPageProps) => {
  const navigate = useNavigate()
  const { data: requests } = useQuery(requestsQuery)
  const countOf = (page: RequestsListPage) =>
    requests === undefined ? {} : { count: requestsOn({ page, list: requests }).length }
  // Only whoever manages Raven sees the tab of every account's requests, or is asked for them.
  const canManage = useCanManage()
  const { data: everyones } = useQuery({ ...everyonesRequestsQuery, enabled: canManage })
  const everyoneTab = {
    value: REQUESTS_PAGES.everyone,
    label: REQUESTS_COPY.pages.everyone,
    ...(everyones === undefined ? {} : { count: everyones.length }),
  }
  const Panel = TAB_PANELS[tab]
  return (
    <MenuPage
      icon="calendar"
      title={REQUESTS_COPY.title}
      back={HOME}
      aside={<p className={styles.intro}>{REQUESTS_WEB_COPY.intros[tab]}</p>}
      spacing={MENU_PAGE_SPACINGS.close}
    >
      <Tabs
        label={REQUESTS_COPY.title}
        tabs={[
          { value: REQUESTS_PAGES.discover, label: REQUESTS_COPY.pages.discover },
          {
            value: REQUESTS_PAGES.pending,
            label: REQUESTS_COPY.pages.pending,
            ...countOf(REQUESTS_PAGES.pending),
          },
          {
            value: REQUESTS_PAGES.added,
            label: REQUESTS_COPY.pages.added,
            ...countOf(REQUESTS_PAGES.added),
          },
          ...(canManage || tab === REQUESTS_PAGES.everyone ? [everyoneTab] : []),
        ]}
        chosen={tab}
        onChoose={(next) => handled(Promise.resolve(navigate(TAB_PATHS[next])))}
      >
        <Panel />
      </Tabs>
      <TmdbCredit />
    </MenuPage>
  )
}
