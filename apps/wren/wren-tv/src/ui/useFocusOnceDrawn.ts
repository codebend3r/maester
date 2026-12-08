import { requestTVFocus } from '@raven/native/headless'
import { type RefObject, useEffect, useRef } from 'react'
import { TVEventHandler } from 'react-native'

// How often a control that opens its screen checks it still has the remote, and how many times at most.
const FOCUS_HOLD = { everyMs: 200, most: 50 } as const

// The names the fork may hand a remote listener as the focus moves; any other name is the person at the remote.
export const FOCUS_NOTICES = { focus: 'focus', blur: 'blur' } as const

const isFocusNotice = (name: string): boolean =>
  Object.values(FOCUS_NOTICES).some((notice) => notice === name)

type UseFocusOnceDrawnProps = {
  view: RefObject<unknown>
  isAsked: boolean
}

type Holding = {
  timer: ReturnType<typeof setInterval>
  listener: ReturnType<typeof TVEventHandler.addListener>
}

const stopHolding = (holding: RefObject<Holding | null>): void => {
  if (holding.current === null) return
  clearInterval(holding.current.timer)
  holding.current.listener?.remove()
  holding.current = null
}

// What the control hands its host view: when it is laid out, and when the remote reaches or leaves it.
type FocusOnceDrawn = { onDrawn: () => void; onReached: () => void; onLeft: () => void }

/**
 * Keeps the remote on a control that opens its screen, when `isAsked` was true as it mounted,
 * until the person first uses the remote. `hasTVPreferredFocus` alone asks before the control is
 * in the window, and the fork retries that only once, so it asks as it is first laid out. tvOS
 * can still refuse that ask, or take the focus back to the sidebar a moment after granting it
 * (a focus update it deferred while the app opened, landing late on a slow simulator), so every
 * `FOCUS_HOLD.everyMs` it asks again whenever the remote is not on it, `FOCUS_HOLD.most` times
 * at most. The first press, swipe or touch of the remote ends the hold, so it never fights the
 * person's own move.
 */
export const useFocusOnceDrawn = ({ view, isAsked }: UseFocusOnceDrawnProps): FocusOnceDrawn => {
  const isPending = useRef(isAsked)
  const hasRemote = useRef(false)
  const holding = useRef<Holding | null>(null)
  const stop = () => stopHolding(holding)
  useEffect(() => () => stopHolding(holding), [])
  const onDrawn = () => {
    if (!isPending.current) return
    isPending.current = false
    let checks = 0
    const check = () => {
      checks += 1
      if (checks >= FOCUS_HOLD.most) stop()
      if (!hasRemote.current) requestTVFocus(view.current)
    }
    holding.current = {
      timer: setInterval(check, FOCUS_HOLD.everyMs),
      listener: TVEventHandler.addListener((event) => {
        if (!isFocusNotice(event.eventType)) stop()
      }),
    }
    check()
  }
  return {
    onDrawn,
    onReached: () => {
      hasRemote.current = true
    },
    onLeft: () => {
      hasRemote.current = false
    },
  }
}
