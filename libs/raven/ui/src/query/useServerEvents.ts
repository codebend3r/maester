import { type QueryClient, useQueryClient } from '@tanstack/react-query'
import {
  type ApiClient,
  type Notification,
  SERVER_EVENT_TYPES,
  type ServerEvent,
  parseServerEvent,
} from '@raven/core'
import { useEffect } from 'react'
import { gathered } from '@/lib/gathered'
import {
  afterBingeEvent,
  afterLibraryEvent,
  afterNotification,
  afterReconnect,
  afterWatched,
} from '@/query/invalidate'

// What an event stream says happened to it, as `EventSource` names it.
export const SERVER_STREAM_EVENTS = { message: 'message', error: 'error', open: 'open' } as const

// The states an event stream is in, with `EventSource`'s `readyState` values.
export const SERVER_STREAM_STATES = { connecting: 0, open: 1, closed: 2 } as const

type ServerStreamEvent = (typeof SERVER_STREAM_EVENTS)[keyof typeof SERVER_STREAM_EVENTS]

type ListenerProps = { data: unknown }

/**
 * The part of an `EventSource` the hook uses, so each platform hands in its
 * own: the browser's, or a library's where there is none. A message's
 * `data` is checked before it is trusted, since the stream is the network.
 * `readyState` is `SERVER_STREAM_STATES.closed` once the source has given up
 * and will not reconnect on its own.
 */
export type ServerEventSource = {
  addEventListener: (type: ServerStreamEvent, listener: (event: ListenerProps) => void) => void
  close: () => void
  readonly readyState: number
}

/**
 * How long after a source gives up on the stream a new one is opened. The
 * server ends a stream when the account loses access or the token expires,
 * and a reconnect it refuses with a 401 leaves the browser's `EventSource`
 * closed for good, so this opens another with whatever credentials are there then.
 */
export const EVENTS_RETRY_MS = 5_000

/**
 * The least time between two reads a viewing change causes. A player saves its spot every
 * couple of seconds, and each save is a viewing change to the account's other screens: the
 * first is followed at once, so Continue watching shows the title as it starts, and the rest
 * are gathered into one read once this has passed.
 */
export const VIEWING_FOLLOW_MS = 10_000

// What a host does with a notification the server sent: shows it as a toast, already logged.
type OnNotification = (notification: Notification) => void

type FollowProps = {
  queryClient: QueryClient
  event: ServerEvent
  onNotification: OnNotification
}

// Reads again what an event says changed.
const follow = ({ queryClient, event, onNotification }: FollowProps): Promise<unknown> => {
  switch (event.type) {
    case SERVER_EVENT_TYPES.library:
      return afterLibraryEvent({ queryClient, libraryId: event.libraryId })
    // A spot, play or mark on another of the account's devices: what a mark made here reads again.
    case SERVER_EVENT_TYPES.viewing:
      return afterWatched(queryClient)
    case SERVER_EVENT_TYPES.binge:
      return afterBingeEvent(queryClient)
    // Logged already by the server, so it shows as it is and joins the log on screen.
    case SERVER_EVENT_TYPES.notification:
      onNotification(event.notification)
      return afterNotification(queryClient)
    default: {
      const unknown: never = event
      return Promise.resolve(unknown)
    }
  }
}

type Connection = {
  source: ServerEventSource | null
  retry: ReturnType<typeof setTimeout> | null
  isDropped: boolean
}

// Calls the listener with the access token each time it changes, null on sign out; returns the unsubscribe.
type AccessTokenChanges = (listener: (token: string | null) => void) => () => void

// A host with no access token, whose stream rides cookies alone.
const NO_ACCESS_TOKEN: AccessTokenChanges = () => () => undefined

// Calls the listener each time the app moves to another server; returns the unsubscribe.
type ServerChanges = (listener: () => void) => () => void

// A host that talks to one server only.
const ONE_SERVER: ServerChanges = () => () => undefined

// A host that shows no toasts; the notification is still on the account's log.
const NO_TOASTS: OnNotification = () => undefined

// Whether this device is playing a video right now.
type IsWatching = () => boolean

// A host that never says it is playing, so every viewing change is read again.
const NEVER_WATCHING: IsWatching = () => false

type ServerEventsForProps = {
  api: ApiClient
  openEvents: (url: string) => ServerEventSource
  onAccessTokenChange?: AccessTokenChanges
  // For a host that switches servers: the stream is opened again on the new one at each switch.
  onServerChange?: ServerChanges
  onNotification?: OnNotification
  /**
   * Whether this device is playing a video now. While it is, a `viewing` event is not followed:
   * its own progress saves come back as that event every few seconds, and reading every listing
   * again each time stalls a slow device. The player reads them again when it closes.
   */
  isWatching?: IsWatching
}

/**
 * The server-event hook over one server's `api`, listening on what
 * `openEvents` opens at its event address. A host whose stream travels with
 * an access token passes `onAccessTokenChange`, so a new token replaces the
 * open stream and signing out closes it. A host that switches servers passes
 * `onServerChange`, so each switch opens the stream again, on the new server's
 * address. A host that plays video passes
 * `isWatching`, so the viewing changes its own player causes are left for the
 * player's close to read again (`afterWatching`), not followed one by one.
 */
export const serverEventsFor = ({
  api,
  openEvents,
  onAccessTokenChange = NO_ACCESS_TOKEN,
  onServerChange = ONE_SERVER,
  onNotification = NO_TOASTS,
  isWatching = NEVER_WATCHING,
}: ServerEventsForProps) => {
  /**
   * Keeps the browsing pages in step with the server as it changes: a
   * library whose folders changed is read again, its listings and counts
   * with it, and whatever pages and favourites its videos show on; a spot,
   * play or mark from another of the account's devices reads Continue
   * watching and the listings again, unless this device is playing a video,
   * whose own saves those mostly are; and a binge change reads the list and
   * Home. The
   * source reconnects on its own when the stream drops, and everything is
   * read again once it is back, for the changes sent while it was down. A
   * stream the source closed is opened again after `EVENTS_RETRY_MS`, and a
   * new access token replaces the open one at once, reading everything again
   * once it opens for what came in between. Signing out closes the stream
   * until someone signs in.
   */
  const useServerEvents = (): void => {
    const queryClient = useQueryClient()
    useEffect(() => {
      const connection: Connection = { source: null, retry: null, isDropped: false }
      const followNow = (event: ServerEvent): void => {
        // A read that fails shows on its own query.
        follow({ queryClient, event, onNotification }).catch(() => undefined)
      }
      // The first viewing change at once, those after it as one read `VIEWING_FOLLOW_MS` on.
      const viewing = gathered({
        run: () => followNow({ type: SERVER_EVENT_TYPES.viewing }),
        every: VIEWING_FOLLOW_MS,
      })
      const close = (): void => {
        connection.source?.close()
        connection.source = null
        if (connection.retry !== null) clearTimeout(connection.retry)
        connection.retry = null
      }
      const open = (): void => {
        const source = openEvents(api.eventsUrl())
        connection.source = source
        source.addEventListener(SERVER_STREAM_EVENTS.message, ({ data }) => {
          const event = typeof data === 'string' ? parseServerEvent(data) : null
          if (event === null) return
          if (event.type !== SERVER_EVENT_TYPES.viewing) return followNow(event)
          if (!isWatching()) viewing.call()
        })
        source.addEventListener(SERVER_STREAM_EVENTS.error, () => {
          connection.isDropped = true
          if (source.readyState !== SERVER_STREAM_STATES.closed) return
          connection.retry = setTimeout(open, EVENTS_RETRY_MS)
        })
        source.addEventListener(SERVER_STREAM_EVENTS.open, () => {
          if (connection.isDropped) afterReconnect(queryClient).catch(() => undefined)
          connection.isDropped = false
        })
      }
      open()
      const unsubscribe = onAccessTokenChange((token) => {
        close()
        if (token === null) return
        connection.isDropped = true
        open()
      })
      // A new server's cache is read afresh by the switch itself, so nothing is read again on open.
      const unsubscribeServer = onServerChange(() => {
        close()
        connection.isDropped = false
        open()
      })
      return () => {
        unsubscribe()
        unsubscribeServer()
        close()
        viewing.stop()
      }
    }, [queryClient])
  }
  return { useServerEvents }
}
