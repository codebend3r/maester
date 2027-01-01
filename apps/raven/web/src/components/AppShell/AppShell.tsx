import { musicLibrariesOf, libraryPath } from '@raven/core'
import { useQuery } from '@tanstack/react-query'
import { type ComponentType, type ReactNode, useId } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { BUTTON_TONES, Button, Icon, classNames, useKeyShortcut } from '@raven/ui'
import { ShellOutlet } from '@/components/ShellOutlet/ShellOutlet'
import { APP_SHELL_COPY } from '@/components/AppShell/copy'
import { isAnyOf, pinnedPages, useIsCurrent } from '@/components/AppShell/currentPage'
import { ShellBar } from '@/components/ShellBar/ShellBar'
import { FollowServer } from '@/components/AppShell/FollowServer'
import { NavTip } from '@/components/AppShell/NavTip'
import { TabBar } from '@/components/AppShell/TabBar'
import { useIsMediumScreen } from '@/components/AppShell/useIsMediumScreen'
import { pinnedKeyOf, usePinnedShortcuts } from '@/components/AppShell/usePinnedShortcuts'
import { useStreamsCount } from '@/components/AppShell/useStreamsCount'
import { CountBadge, CountedIcon } from '@/components/CountedIcon/CountedIcon'
import { LibraryIcon } from '@/components/LibraryIcon/LibraryIcon'
import { ServerSwitcher } from '@/components/ServerSwitcher/ServerSwitcher'
import { Logo } from '@/components/Logo/Logo'
import { RequestCartButton } from '@/components/RequestCart/RequestCartButton'
import { AdminOnly } from '@/components/AdminOnly/AdminOnly'
import { SiteSearch } from '@/components/SiteSearch/SiteSearch'
import { type PinnedLibrary, followPin, usePinnedLibraries } from '@/lib/pins'
import { librariesQuery } from '@/lib/queries'
import { keepsSeveralServers, useServers } from '@/lib/servers'
import { usePageTitle } from '@/components/AppShell/usePageTitle'
import { useScrollReset } from '@/lib/useScrollReset'
import { ravenVersion } from '@/lib/version'
import { useInProgressCount } from '@/downloads/DownloadsPage/useVisibleDownloads'
import { BROWSER_PLAY_PATH } from '@/browserDownloads/paths'
import { useDownloadsHostOrNone } from '@/stores/downloadsHost'
import { useServerReach } from '@/stores/serverReach'
import { SIDE_MENU_KEY, useSideMenu } from '@/stores/sideMenu'
import styles from '@/components/AppShell/AppShell.module.scss'
import { NAV_PLACES } from '@/components/AppShell/navPlaces'
import type { TabTarget } from '@/components/TabStrip/TabStrip'
import { APP_PATHS } from '@/lib/appPaths'

type NavItemProps = {
  to: string
  patterns: readonly string[]
  icon: ReactNode
  label: string
  isIconsOnly: boolean
  note?: string
  // A line in very small type under the name: a pinned library's server, when there are several.
  detail?: string
  // Heard before the link opens its page, as a pin on another server switches to it.
  onClick?: () => void
  // The key that opens it from anywhere in the frame, as the first pinned libraries have.
  keyShortcut?: string
}

/**
 * A row of the side menu, marked as current when the location matches any
 * of its patterns. Down to its icon, it keeps its name for screen readers
 * and shows it as a tooltip at once. A note adds its word to the name both ways:
 * `Tutorials (locked)`; a detail shows under the name, and in the tooltip after it.
 */
const NavItem = ({
  to,
  patterns,
  icon,
  label,
  isIconsOnly,
  note,
  detail,
  onClick,
  keyShortcut,
}: NavItemProps) => {
  const isCurrent = useIsCurrent(patterns)
  const suffix = note ? APP_SHELL_COPY.noteSuffix(note) : ''
  const detailSuffix = detail ? APP_SHELL_COPY.noteSuffix(detail) : ''
  return (
    <NavTip text={`${label}${suffix}${detailSuffix}`} isOn={isIconsOnly}>
      {(handlers) => (
        <Link
          to={to}
          className={styles.navLink}
          aria-current={isCurrent ? 'page' : undefined}
          aria-keyshortcuts={keyShortcut}
          onClick={onClick}
          {...handlers}
        >
          {icon}
          <span
            className={classNames([
              isIconsOnly ? 'visually-hidden' : styles.label,
              !!detail && styles.stacked,
            ])}
          >
            {label}
            {!!note && <span className="visually-hidden">{suffix}</span>}
            {!!detail && (
              <span className={styles.server}>
                <span className="visually-hidden">{APP_SHELL_COPY.on}</span>
                {detail}
              </span>
            )}
          </span>
        </Link>
      )}
    </NavTip>
  )
}

type PinnedNavItemProps = {
  pinned: PinnedLibrary
  isIconsOnly: boolean
  // The key that opens it, for the first four; undefined past them.
  keyShortcut: string | undefined
}

/**
 * A pinned library's row: its type's icon, a lock on a locked one, and its server's name under
 * it while the account keeps several and has not turned that off. One on another server switches to it as it opens.
 */
const PinnedNavItem = ({ pinned, isIconsOnly, keyShortcut }: PinnedNavItemProps) => {
  const { library, serverNote } = pinned
  return (
    <NavItem
      to={libraryPath(library.id)}
      patterns={pinnedPages(pinned)}
      icon={<LibraryIcon settings={library.settings} />}
      label={library.name}
      isIconsOnly={isIconsOnly}
      note={library.settings.locked ? APP_SHELL_COPY.locked : undefined}
      detail={serverNote}
      onClick={() => followPin(pinned)}
      keyShortcut={keyShortcut}
    />
  )
}

type PlaceNavItemProps = {
  place: TabTarget
  isIconsOnly: boolean
  // A count over its icon, none at 0, and what it is of, said after its name.
  count?: number
  note?: string | undefined
}

// A place's row: its icon and its name.
const PlaceNavItem = ({ place, isIconsOnly, count = 0, note }: PlaceNavItemProps) => (
  <NavItem
    to={place.to}
    patterns={place.patterns}
    icon={<CountedIcon icon={place.icon} count={count} />}
    label={place.label}
    isIconsOnly={isIconsOnly}
    note={note}
  />
)

// Streams' row, with how many people are streaming over its icon while anyone is.
const StreamsNavItem = (props: PlaceNavItemProps) => (
  <PlaceNavItem {...props} {...useStreamsCount()} />
)

// The places whose row says more than its name, by their path.
const PLACE_ITEMS: ReadonlyMap<string, ComponentType<PlaceNavItemProps>> = new Map([
  [NAV_PLACES.streams.to, StreamsNavItem],
])

type NavItemsProps = { places: readonly TabTarget[]; isIconsOnly: boolean }

// Rows of the side menu, one for each place, in the order given.
const NavItems = ({ places, isIconsOnly }: NavItemsProps) =>
  places.map((place) => {
    const Item = PLACE_ITEMS.get(place.to) ?? PlaceNavItem
    return <Item key={place.to} place={place} isIconsOnly={isIconsOnly} />
  })

// Libraries while a pinned library is open, which that library's own row marks instead.
const PINNED_LIBRARIES = {
  ...NAV_PLACES.libraries,
  patterns: [NAV_PLACES.libraries.to],
} as const satisfies TabTarget

// What only whoever may manage sees, under Libraries.
const MANAGE_PLACES = [
  NAV_PLACES.curate,
  NAV_PLACES.streams,
  NAV_PLACES.reports,
  NAV_PLACES.everyonesHistory,
] as const satisfies readonly TabTarget[]

// The account's own pages that need the server.
const ACCOUNT_PLACES = [
  NAV_PLACES.history,
  NAV_PLACES.notifications,
] as const satisfies readonly TabTarget[]

// The side menu's places that need the server, in their groups.
type AppPlaces = {
  // Over the pinned libraries.
  top: readonly TabTarget[]
  // Libraries, at the head of the Manage group.
  libraries: readonly TabTarget[]
  // What only whoever may manage sees.
  manage: readonly TabTarget[]
  // The account's own pages.
  account: readonly TabTarget[]
}

// Out of the server's reach none of them opens, so none is offered.
const OFFLINE_PLACES = {
  top: [],
  libraries: [],
  manage: [],
  account: [],
} as const satisfies AppPlaces

type AppPlacesForProps = { isOffline: boolean; isPinnedOpen: boolean }

// The places open now: none while the server is out of reach.
const appPlacesFor = ({ isOffline, isPinnedOpen }: AppPlacesForProps): AppPlaces => {
  if (isOffline) return OFFLINE_PLACES
  const libraries = isPinnedOpen ? PINNED_LIBRARIES : NAV_PLACES.libraries
  return {
    top: [NAV_PLACES.home, NAV_PLACES.studios],
    libraries: [libraries],
    manage: MANAGE_PLACES,
    account: ACCOUNT_PLACES,
  }
}

// What every frame keeps, the server in reach or not.
const APP_PLACES = [
  NAV_PLACES.settings,
  NAV_PLACES.shortcuts,
] as const satisfies readonly TabTarget[]

type HostNavItemProps = { isIconsOnly: boolean }

type DownloadsNavItemProps = HostNavItemProps

// The downloads' row, where the page keeps any, with how many are under way.
const DownloadsNavItem = ({ isIconsOnly }: DownloadsNavItemProps) => {
  const inProgress = useInProgressCount()
  return (
    <NavItem
      to={NAV_PLACES.downloads.to}
      patterns={[NAV_PLACES.downloads.to, BROWSER_PLAY_PATH]}
      icon={<CountedIcon icon={NAV_PLACES.downloads.icon} count={inProgress} />}
      label={NAV_PLACES.downloads.label}
      isIconsOnly={isIconsOnly}
      note={inProgress > 0 ? APP_SHELL_COPY.inProgress(inProgress) : undefined}
    />
  )
}

type ManageGroupProps = { isIconsOnly: boolean; children: ReactNode }

/**
 * Libraries to Settings under a Manage button that folds them away and
 * remembers it, the menu open or down to its icons, where the button keeps
 * only its chevron and names itself in a tooltip. Folded, it carries the
 * number of people streaming that the row it hides would.
 */
const ManageGroup = ({ isIconsOnly, children }: ManageGroupProps) => {
  const groupId = useId()
  const isOpen = useSideMenu((state) => state.isManageOpen)
  const toggleManage = useSideMenu((state) => state.toggleManage)
  const { count, note } = useStreamsCount()
  const suffix = !isOpen && !!note ? APP_SHELL_COPY.noteSuffix(note) : ''
  return (
    <>
      <NavTip
        text={`${isOpen ? APP_SHELL_COPY.hideManage : APP_SHELL_COPY.showManage}${suffix}`}
        isOn={isIconsOnly}
      >
        {(handlers) => (
          <button
            type="button"
            className={styles.manageToggle}
            aria-expanded={isOpen}
            aria-controls={groupId}
            aria-label={isIconsOnly ? `${APP_SHELL_COPY.manage}${suffix}` : undefined}
            onClick={toggleManage}
            {...handlers}
          >
            {!isIconsOnly && (
              <span className={styles.manageLabel}>
                {APP_SHELL_COPY.manage}
                <span className="visually-hidden">{suffix}</span>
              </span>
            )}
            <CountBadge count={isOpen ? 0 : count} className={styles.manageCount} />
            <span className={styles.chevron}>
              <Icon name="expand" size={16} />
            </span>
          </button>
        )}
      </NavTip>
      <div id={groupId} className={styles.manage} hidden={!isOpen}>
        {children}
      </div>
    </>
  )
}

// What B does on a medium screen, where the menu keeps to its icons.
const ignore = () => undefined

// How wide the side menu is: open, or down to its icons.
const MENU_WIDTHS = {
  open: 'open',
  icons: 'icons',
} as const

type MenuWidth = (typeof MENU_WIDTHS)[keyof typeof MENU_WIDTHS]

// What heads the pinned libraries: a rule for the icons alone, the word in the open menu.
const PINNED_MARKS = {
  [MENU_WIDTHS.icons]: () => <span className={styles.rule} aria-hidden="true" />,
  [MENU_WIDTHS.open]: () => (
    <p className={styles.eyebrow} aria-hidden="true">
      {APP_SHELL_COPY.pinned}
    </p>
  ),
} as const satisfies Record<MenuWidth, ComponentType>

/**
 * The frame around every browsing page. Beside the page, the side menu
 * holds still as the page scrolls: the logo, Home and Studios, then under a
 * Pinned heading the account's pinned libraries (the first four opened by 1
 * to 4 too) on every server it keeps, each with its type's icon (with a
 * lock on it for a locked one, whatever its type) and, while the account
 * keeps more than one server, that server's name in very small type, an
 * open one marked instead of Libraries; one on another server switches to
 * it. At its foot, while there are several servers, the server in use,
 * which switches between them; then Libraries and Settings, under a rule
 * and a Manage button that folds them away, open menu or icons alone, then
 * Shortcuts, which never folds, over Raven's version and the toggle. The
 * menu collapses to its icons with B or the toggle and stays that way
 * across visits; on a medium screen it is down to its icons whatever the
 * toggle says, so there the toggle and B step aside. A phone has no side
 * menu but a tab bar along the foot of the screen. Over every page, a bar
 * holds a row of the browsing places, Continue watching, Binge, Coming soon
 * (what TMDB says is on its way), Favourites and, while a music library
 * exists, Music (the music mode at `/music`), down to their icons on a
 * medium screen and left to the tab bar on a phone; level with them in its
 * corner, how many people are streaming for whoever may manage while anyone
 * is, the theme button and, for whoever is signed in, the account button
 * with Sign out, beside the request cart, which holds still in the window's
 * corner as the page scrolls; under them the search through every library; on a phone,
 * as in the phone app, only Home keeps the search, and elsewhere the corner
 * sits level with the page's way back. While the frame is open, what the
 * pages show follows the server's changes, and the admin lock coming on or
 * going off. The player leaves the frame behind for the whole screen.
 * Inside Raven player the menu adds Downloads over Settings, and the window
 * is dragged by a strip along its top; while the app cannot reach its
 * server, the frame keeps only those two and what needs no server.
 */
export const AppShell = () => {
  usePageTitle()
  const navId = useId()
  const { pathname, key } = useLocation()
  const { collapsed, toggle } = useSideMenu()
  const isMediumScreen = useIsMediumScreen()
  const isIconsOnly = collapsed || isMediumScreen
  const hasDownloads = useDownloadsHostOrNone() !== null
  const isOffline = useServerReach((state) => state.isOffline)
  const libraries = useQuery({ ...librariesQuery, enabled: !isOffline })
  const pinned = usePinnedLibraries()
  const servers = useServers()
  const hasServers = keepsSeveralServers(servers)
  const hasMusic = !isOffline && musicLibrariesOf(libraries.data ?? []).length > 0
  const PinnedMark = PINNED_MARKS[isIconsOnly ? MENU_WIDTHS.icons : MENU_WIDTHS.open]
  const isPinnedOpen = pinned.some((entry) => isAnyOf({ patterns: pinnedPages(entry), pathname }))
  const places = appPlacesFor({ isOffline, isPinnedOpen })

  useKeyShortcut({ key: SIDE_MENU_KEY, onPress: isMediumScreen ? ignore : toggle })
  usePinnedShortcuts(pinned)
  useScrollReset()

  return (
    <div className={collapsed ? `${styles.shell} ${styles.collapsed}` : styles.shell}>
      {!isOffline && <FollowServer />}
      <nav id={navId} className={styles.side} aria-label={APP_SHELL_COPY.main}>
        <Link to={APP_PATHS.home} className={styles.home}>
          <Logo isMarkOnly={isIconsOnly} />
        </Link>
        <div className={styles.links}>
          <NavItems places={places.top} isIconsOnly={isIconsOnly} />
          {pinned.length > 0 && (
            <>
              <PinnedMark />
              <ul className={styles.pinned} aria-label={APP_SHELL_COPY.pinned}>
                {pinned.map((entry, index) => (
                  <li key={entry.key} className={styles.pinnedItem}>
                    <PinnedNavItem
                      pinned={entry}
                      isIconsOnly={isIconsOnly}
                      keyShortcut={pinnedKeyOf({ index })}
                    />
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
        <div className={styles.dock}>
          <ManageGroup isIconsOnly={isIconsOnly}>
            {hasServers && <ServerSwitcher servers={servers} isIconsOnly={isIconsOnly} />}
            <NavItems places={places.libraries} isIconsOnly={isIconsOnly} />
            <AdminOnly>
              <NavItems places={places.manage} isIconsOnly={isIconsOnly} />
            </AdminOnly>
            <NavItems places={places.account} isIconsOnly={isIconsOnly} />
            {hasDownloads && <DownloadsNavItem isIconsOnly={isIconsOnly} />}
            <NavItems places={APP_PLACES} isIconsOnly={isIconsOnly} />
            <AdminOnly>
              <NavItems places={[NAV_PLACES.design]} isIconsOnly={isIconsOnly} />
            </AdminOnly>
          </ManageGroup>
          {!isMediumScreen && (
            <div className={styles.foot}>
              <div className={styles.toggle}>
                <Button
                  tone={BUTTON_TONES.ghost}
                  icon="sidebar"
                  className={styles.toggleButton}
                  aria-label={APP_SHELL_COPY.sideMenu}
                  aria-expanded={!collapsed}
                  aria-controls={navId}
                  aria-keyshortcuts="B"
                  title={
                    collapsed ? APP_SHELL_COPY.expandSideMenu : APP_SHELL_COPY.collapseSideMenu
                  }
                  onClick={toggle}
                />
              </div>
              {!collapsed && (
                <p className={styles.version}>{APP_SHELL_COPY.version(ravenVersion)}</p>
              )}
            </div>
          )}
        </div>
      </nav>
      <main
        className={classNames([styles.main, pathname !== APP_PATHS.home && styles.awayFromHome])}
      >
        <ShellBar
          className={classNames([styles.bar, !isOffline && styles.withCart])}
          cornerClassName={styles.corner}
          hasMusic={hasMusic}
          search={<SiteSearch className={styles.search} />}
        />
        <div className={styles.page}>
          <ShellOutlet pageKey={key} />
        </div>
      </main>
      {!isOffline && <RequestCartButton />}
      <TabBar hasMusic={hasMusic} pinned={pinned} servers={hasServers ? servers : []} />
    </div>
  )
}
