import { type ComponentType, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { APP_SHELL_COPY } from '@/components/AppShell/copy'
import { isAnyOf } from '@/components/AppShell/currentPage'
import { MoreSheet } from '@/components/AppShell/MoreSheet'
import { NAV_PLACES } from '@/components/AppShell/navPlaces'
import { useStreamsCount } from '@/components/AppShell/useStreamsCount'
import { Tab, TabButton, TabStrip, type TabTarget } from '@/components/TabStrip/TabStrip'
import { APP_PATHS } from '@/lib/appPaths'
import type { PinnedLibrary } from '@/lib/pins'
import type { ServerEntry } from '@/lib/servers'
import { useDownloadsHostOrNone } from '@/stores/downloadsHost'
import { useServerReach } from '@/stores/serverReach'

// History marks both its pages here, since everyone's has no tab of its own.
const HISTORY_TAB = {
  ...NAV_PLACES.history,
  patterns: [APP_PATHS.history, APP_PATHS.everyonesHistory],
} as const satisfies TabTarget

// The four tabs that open a page, in the bar's order, the phone apps' too.
const PAGE_TABS = [
  NAV_PLACES.home,
  NAV_PLACES.binge,
  NAV_PLACES.favourites,
  NAV_PLACES.libraries,
] as const satisfies readonly TabTarget[]

const MANAGE_TABS = [
  NAV_PLACES.admin,
  NAV_PLACES.curate,
  NAV_PLACES.streams,
  { ...NAV_PLACES.reports, label: APP_SHELL_COPY.reports },
] as const satisfies readonly TabTarget[]

// The pages that need no server: the downloads, wherever the page keeps any, inside Raven or in a browser that can.
const useHostTabs = (): readonly TabTarget[] => {
  const hasDownloads = useDownloadsHostOrNone() !== null
  return hasDownloads ? [NAV_PLACES.downloads] : []
}

type TabBarProps = {
  // Whether a music library exists, so More offers the music mode.
  hasMusic: boolean
  // The pinned libraries, which More lists under the rest, as the phone app's sheet does.
  pinned: readonly PinnedLibrary[]
  // The servers More offers to switch between; none where there is nothing to switch.
  servers: readonly ServerEntry[]
}

// While Raven cannot reach its server: the pages that need none, with no More.
const OfflineTabBar = () => {
  const hostTabs = useHostTabs()
  return (
    <TabStrip label={APP_SHELL_COPY.tabs}>
      {[...hostTabs, NAV_PLACES.settings].map((tab) => (
        <Tab key={tab.to} {...tab} />
      ))}
    </TabStrip>
  )
}

const OnlineTabBar = ({ hasMusic, pinned, servers }: TabBarProps) => {
  const { pathname } = useLocation()
  const hostTabs = useHostTabs()
  const streams = useStreamsCount()
  const moreButton = useRef<HTMLButtonElement>(null)
  const [openedOn, setOpenedOn] = useState<string | null>(null)
  // A new page closes the sheet, whichever way it came.
  if (openedOn !== null && openedOn !== pathname) setOpenedOn(null)
  const isOpen = openedOn === pathname

  const moreTabs = [
    ...(hasMusic ? [NAV_PLACES.music] : []),
    NAV_PLACES.studios,
    NAV_PLACES.comingSoon,
    HISTORY_TAB,
    NAV_PLACES.notifications,
    ...hostTabs,
    NAV_PLACES.settings,
  ]
  const isMoreCurrent = isAnyOf({
    patterns: [...moreTabs, ...MANAGE_TABS].flatMap((tab) => tab.patterns),
    pathname,
  })
  const closeMore = () => {
    setOpenedOn(null)
    moreButton.current?.focus()
  }
  const leaveMore = () => setOpenedOn(null)

  return (
    <>
      <TabStrip label={APP_SHELL_COPY.tabs}>
        {PAGE_TABS.map((tab) => (
          <Tab key={tab.to} {...tab} />
        ))}
        <TabButton
          ref={moreButton}
          icon="more"
          label={APP_SHELL_COPY.more}
          isMarked={isOpen || isMoreCurrent}
          isExpanded={isOpen}
          {...streams}
          onClick={() => setOpenedOn(pathname)}
        />
      </TabStrip>
      {isOpen && (
        <MoreSheet
          entries={moreTabs}
          pinned={pinned}
          servers={servers}
          manageEntries={MANAGE_TABS}
          onClose={closeMore}
          onChoose={leaveMore}
        />
      )}
    </>
  )
}

const REACH_KINDS = { online: 'online', offline: 'offline' } as const
type ReachKind = (typeof REACH_KINDS)[keyof typeof REACH_KINDS]

const TAB_BARS = {
  [REACH_KINDS.online]: OnlineTabBar,
  [REACH_KINDS.offline]: OfflineTabBar,
} as const satisfies Record<ReachKind, ComponentType<TabBarProps>>

/**
 * A phone's way round, in place of the side menu: five tabs along the foot
 * of the screen. Home, Binge, Favourites, Libraries (which any library's
 * pages mark), then More, which opens a sheet of the rest: Music while a
 * music library exists, Studios, Requests, Play history, Notifications,
 * Downloads wherever the page keeps any, Settings, then the pinned
 * libraries, the servers to switch between while there are several, and for
 * whoever may manage, Admin, Streams and Reports. More is marked while its
 * sheet is open or one of its pages is, and wears the count its Streams tile
 * does while anyone streams. The sheet closes on a choice, Escape, a tap on the
 * page or a new page. While the server cannot be reached, the bar keeps only
 * Downloads and Settings, with no More.
 */
export const TabBar = (props: TabBarProps) => {
  const isOffline = useServerReach((state) => state.isOffline)
  const Bar = TAB_BARS[isOffline ? REACH_KINDS.offline : REACH_KINDS.online]
  return <Bar {...props} />
}
