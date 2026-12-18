import { DOUBLE_TAP_MS, type SurfaceTap, type TouchSide, stepTap } from '@raven/core'
import { type RefObject, useEffect, useRef } from 'react'

type UseTapLadderProps = {
  // A double tap's skip that way, and each quick tap that goes on from it.
  onSkip: (side: TouchSide) => void
  // Every tap that is no skip, at once: it may yet turn out the first of a double tap.
  onTap?: () => void
  // The same tap once the double tap's window has passed with no second: a lone tap for sure.
  onLone: () => void
}

type Wait = RefObject<ReturnType<typeof setTimeout> | null>

// Drops the lone tap still waiting out the double tap's window, so it answers nothing.
const dropWait = (waiting: Wait) => {
  if (waiting.current !== null) clearTimeout(waiting.current)
  waiting.current = null
}

/**
 * Taps on a surface split in halves, by core's `stepTap`: a double tap on the right half skips
 * forward and on the left half back, each further quick tap skipping again. A tap that is no
 * skip is `onTap` at once and, only when no second tap makes a pair of it within the double
 * tap's window, `onLone` after it, so what a lone tap does is never done and undone by a double
 * tap. The video's picture and Now Playing's cover share it. `forget` drops the last tap and
 * what it was waiting to do, for a hold that starts in its place.
 */
export const useTapLadder = ({ onSkip, onTap, onLone }: UseTapLadderProps) => {
  const last = useRef<SurfaceTap | null>(null)
  const waiting: Wait = useRef(null)
  // The answer as the latest render has it, since the wait outlives the render that started it.
  const lone = useRef(onLone)
  useEffect(() => {
    lone.current = onLone
  })
  useEffect(() => () => dropWait(waiting), [])
  const tap = (side: TouchSide) => {
    dropWait(waiting)
    const step = stepTap({ last: last.current, side, at: Date.now() })
    last.current = step
    if (step.isSkip) {
      onSkip(side)
      return
    }
    onTap?.()
    waiting.current = setTimeout(() => {
      waiting.current = null
      lone.current()
    }, DOUBLE_TAP_MS)
  }
  const forget = () => {
    dropWait(waiting)
    last.current = null
  }
  return { tap, forget }
}
