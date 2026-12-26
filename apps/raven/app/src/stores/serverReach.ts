import { SERVER_STREAM_EVENTS, type ServerEventSource } from '@raven/ui/headless'
import { create } from 'zustand'

type ServerReach = {
  // How many times in a row the event stream has failed since it last opened.
  misses: number
}

/**
 * How well the active server is reached, by the one connection the app keeps open to it, its
 * event stream: it reopens itself on a wait that doubles, so each miss in a row is a longer
 * silence. What polls the server waits while it is out of reach.
 */
export const useServerReach = create<ServerReach>()(() => ({ misses: 0 }))

/**
 * The misses in a row that put a server out of reach: one alone is a stream dropped and opened
 * again a second later, or the app coming back from the background.
 */
const MISSES_OUT_OF_REACH = 2

export const isServerInReach = ({ misses }: ServerReach): boolean => misses < MISSES_OUT_OF_REACH

type OpenEvents = (url: string) => ServerEventSource

// `openEvents` with each stream it opens telling `useServerReach` how it goes, afresh for each one.
export const noteReachOf =
  (openEvents: OpenEvents): OpenEvents =>
  (url) => {
    useServerReach.setState({ misses: 0 })
    const source = openEvents(url)
    source.addEventListener(SERVER_STREAM_EVENTS.open, () => useServerReach.setState({ misses: 0 }))
    source.addEventListener(SERVER_STREAM_EVENTS.error, () =>
      useServerReach.setState(({ misses }) => ({ misses: misses + 1 })),
    )
    return source
  }
