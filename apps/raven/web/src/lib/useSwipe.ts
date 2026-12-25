import { STEPS, type Step } from '@raven/core'
import { type TouchEvent, useRef } from 'react'

// How far a finger travels sideways before it counts as a swipe, in CSS pixels.
const SWIPE_DISTANCE = 48

type UseSwipeProps = {
  // Heard with the way a swipe goes: left to what comes next, right to what came before.
  onSwipe: (step: Step) => void
}

type SwipePoint = { x: number; y: number }

type TouchPlace = Pick<Touch, 'clientX' | 'clientY'>

const pointOf = (touch: TouchPlace | undefined): SwipePoint | null =>
  touch === undefined ? null : { x: touch.clientX, y: touch.clientY }

/**
 * The touch handlers of an element a finger swipes across: a swipe left goes on, one right goes
 * back. A finger that travels further down the page than across it is scrolling.
 */
export const useSwipe = ({ onSwipe }: UseSwipeProps) => {
  const start = useRef<SwipePoint | null>(null)
  return {
    onTouchStart: (event: TouchEvent) => {
      // Two fingers are zooming in, not swiping.
      start.current = event.touches.length > 1 ? null : pointOf(event.touches[0])
    },
    onTouchEnd: (event: TouchEvent) => {
      const from = start.current
      const to = pointOf(event.changedTouches[0])
      start.current = null
      if (from === null || to === null) return
      const travel = to.x - from.x
      if (Math.abs(travel) < SWIPE_DISTANCE || Math.abs(to.y - from.y) > Math.abs(travel)) return
      onSwipe(travel < 0 ? STEPS.next : STEPS.previous)
    },
  }
}
