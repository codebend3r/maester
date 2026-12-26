import { beforeEach, describe, expect, it } from 'bun:test'
import { SERVER_STREAM_EVENTS, type ServerEventSource } from '@raven/ui/headless'

import { isServerInReach, noteReachOf, useServerReach } from '@/stores/serverReach'

const isInReach = () => isServerInReach(useServerReach.getState())

type AddListener = ServerEventSource['addEventListener']
type Listener = Parameters<AddListener>[1]
type StreamEvent = Parameters<AddListener>[0]

// An event stream a test makes events happen on.
const openStream = () => {
  const heard = new Map<StreamEvent, Listener[]>()
  noteReachOf(() => ({
    addEventListener: (event: StreamEvent, listener: Listener) => {
      heard.set(event, [...(heard.get(event) ?? []), listener])
    },
    close: () => {},
    readyState: 1,
  }))('/api/events')
  return (event: StreamEvent) => heard.get(event)?.forEach((listener) => listener({ data: null }))
}

describe('serverReach', () => {
  beforeEach(() => useServerReach.setState({ misses: 0 }))

  it('keeps a server in reach through one drop, as coming back from the background is', () => {
    const say = openStream()
    say(SERVER_STREAM_EVENTS.open)
    say(SERVER_STREAM_EVENTS.error)
    expect(isInReach()).toBe(true)
  })

  it('puts it out of reach at the second miss in a row, until the stream opens again', () => {
    const say = openStream()
    say(SERVER_STREAM_EVENTS.error)
    say(SERVER_STREAM_EVENTS.error)
    expect(isInReach()).toBe(false)
    say(SERVER_STREAM_EVENTS.open)
    expect(isInReach()).toBe(true)
  })

  it('starts afresh with each stream, so one server says nothing of the next', () => {
    useServerReach.setState({ misses: 5 })
    openStream()
    expect(isInReach()).toBe(true)
  })
})
