import type { DeviceSession } from '@raven/core'
import { useEffect, useRef, useState } from 'react'
import {
  DEVICE_LINK_STATES,
  type DeviceLink,
  type OpenedDeviceSignIn,
  watchDeviceSignIn,
} from '@/lib/deviceLink'

type WaitProps = { ms: number; signal: AbortSignal }

// A wait that a gone screen cuts short: its timer is dropped and it never ends.
const waitUnless = ({ ms, signal }: WaitProps): Promise<void> =>
  new Promise((resolve) => {
    const timer = setTimeout(resolve, ms)
    signal.addEventListener('abort', () => clearTimeout(timer), { once: true })
  })

type UseDeviceLinkProps = {
  // Starts a sign-in; null where the server offers none. A new function starts over with a new code, so keep it stable.
  open: () => Promise<OpenedDeviceSignIn | null>
  // Whether the screen offers a code at all: false asks for none.
  isAsking: boolean
  onApproved: (session: DeviceSession) => void
}

/**
 * A sign-in screen's code to scan: starts a sign-in while the screen asks for the account, keeps
 * the code to show as `link` (null where there is none), and hands `onApproved` the session of
 * whoever approved it. `renewLink` asks for a new code once the last ran out.
 */
export const useDeviceLink = ({ open, isAsking, onApproved }: UseDeviceLinkProps) => {
  const [link, setLink] = useState<DeviceLink | null>(null)
  // A watch ends with its last code; the viewer's ask for a new one starts another.
  const [isWatching, setWatching] = useState(true)
  // The watch outlives renders, so it ends through the latest `onApproved`, not the first.
  const approved = useRef(onApproved)
  useEffect(() => {
    approved.current = onApproved
  })

  useEffect(() => {
    if (!isAsking || !isWatching) return undefined
    const stop = new AbortController()
    const { signal } = stop
    const watched = watchDeviceSignIn({
      open,
      wait: (ms) => waitUnless({ ms, signal }),
      now: Date.now,
      isStopped: () => signal.aborted,
      onLink: setLink,
    })
    const end = (session: DeviceSession | null) => {
      if (signal.aborted) return
      setWatching(false)
      if (session !== null) approved.current(session)
    }
    // A watch that failed, as on a lost network, ends as a code that ran out: the viewer asks again.
    const fail = () => {
      if (signal.aborted) return
      setLink({ kind: DEVICE_LINK_STATES.expired })
      setWatching(false)
    }
    watched.then(end, fail).catch(() => undefined)
    return () => stop.abort()
  }, [open, isAsking, isWatching])

  return { link, renewLink: () => setWatching(true) }
}
