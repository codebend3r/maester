import { useQueries, useQuery } from '@tanstack/react-query'
import {
  DEFAULT_ACCOUNT_PREFERENCES,
  type Library,
  type LibraryPin,
  type PinRef,
  type ServerId,
  pinnedIdsListedOn,
  pinsInOrder,
} from '@raven/core'
import {
  accountPreferencesQuery,
  libraryPinsQuery,
  serverLibrariesQuery,
  useActiveServer,
} from '@raven/ui/headless'
import { useAccountData } from '@/lib/accountData'
import { otherServerReadsFor } from '@/lib/otherServers'
import { librariesQuery } from '@/lib/queries'
import {
  type ServerEntry,
  isActiveEntry,
  isReachableFromPage,
  keepsSeveralServers,
  switchTo,
  useActiveServerId,
  useServers,
} from '@/lib/servers'
import { useDesktopBridge } from '@/stores/desktop'
import { useServerReach } from '@/stores/serverReach'

/** A library the account pinned (or the owner, while the account follows the owner's pins), with the server it is on. */
export type PinnedLibrary = {
  /** Unique across servers, as two servers may each have a library 3. */
  key: string
  /** The pin it stands for, which Settings moves and unpins. */
  pin: PinRef
  library: Library
  server: ServerEntry
  /** Its server's name, shown under it while the account keeps several servers and has not turned that off. */
  serverNote: string | undefined
  /** Whether its server is the one in use, so it opens without a switch. */
  isOnActiveServer: boolean
}

/** Opening a pin on another server than the one in use switches to it first. */
export const followPin = ({ server, isOnActiveServer }: PinnedLibrary): void => {
  if (!isOnActiveServer) switchTo(server)
}

/** The account's pins on every server in its order: its own, or the owner's while it follows them; none while there is none. */
const usePins = (): LibraryPin[] => useQuery(libraryPinsQuery(useAccountData())).data ?? []

/**
 * The ids of the libraries pinned on the server in use that it lists for this viewer, in the
 * account's order, so the owner's pin on a library a member may not see never empties the
 * member's Home.
 */
export const usePinnedHere = (): readonly number[] => {
  const pins = usePins()
  const serverId = useActiveServerId()
  const { data: libraries } = useQuery(librariesQuery)
  return pinnedIdsListedOn({ pins, serverId, libraries })
}

/** Whether pins name their server: the account's choice, on until it turns it off. */
const useShowPinServers = (): boolean =>
  useQuery(accountPreferencesQuery(useAccountData())).data?.showPinServers ??
  DEFAULT_ACCOUNT_PREFERENCES.showPinServers

/** A server that says its id, which a pin can name. */
type NamedServer = ServerEntry & { serverId: ServerId }

const isNamed = (server: ServerEntry): server is NamedServer => server.serverId !== null

/**
 * The side menu's pinned libraries: the account's pins on every server it keeps, in the account's
 * own order across servers, so each opens its library from whichever server is in use. The server in use gives
 * its libraries from the page's own listing; another server is asked for its list through its
 * own client. A pin whose library is gone from its server (deleted, or locked for this account)
 * and the pins on a server that does not answer, or that this page may not call, are left out
 * rather than shown as links that would open nothing; they come back once their server lists
 * them again. While the server in use is out of reach none show, since they would open pages
 * that need it. Each names its server while the account keeps several, unless it turned that off.
 */
export const usePinnedLibraries = (): PinnedLibrary[] => {
  const isOffline = useServerReach((state) => state.isOffline)
  const servers = useServers()
  const active = useActiveServer((state) => state.active)
  const pins = usePins()
  const shouldNameServers = useShowPinServers() && keepsSeveralServers(servers)
  const reads = otherServerReadsFor(useDesktopBridge((state) => state.desktop))
  const here = useQuery({ ...librariesQuery, enabled: !isOffline }).data ?? []
  const others = servers
    .filter(isNamed)
    .filter(
      (server) =>
        !isActiveEntry({ server, active }) &&
        pins.some((pin) => pin.serverId === server.serverId) &&
        isReachableFromPage({ origin: server.origin }),
    )
  const theirs = useQueries({
    queries: others.map(({ serverId, apiBase }) => ({
      ...serverLibrariesQuery({ serverId, api: reads.librariesOf({ serverId, apiBase }) }),
      enabled: !isOffline,
    })),
  })
  if (isOffline) return []
  const librariesOf = (serverId: ServerId | null): readonly Library[] =>
    theirs[others.findIndex((server) => server.serverId === serverId)]?.data ?? []
  const places = servers.map((server) => {
    const isOnActiveServer = isActiveEntry({ server, active })
    return {
      server,
      serverId: server.serverId,
      isOnActiveServer,
      libraries: isOnActiveServer ? here : librariesOf(server.serverId),
    }
  })
  return pinsInOrder({ pins, places }).map(
    ({ pin, library, place: { server, isOnActiveServer } }) => ({
      key: `${server.key}:${library.id}`,
      pin: { serverId: pin.serverId, libraryId: pin.libraryId },
      library,
      server,
      serverNote: shouldNameServers ? server.name : undefined,
      isOnActiveServer,
    }),
  )
}
