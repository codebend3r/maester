import { useEffect, useRef } from 'react'
import { useTVEventHandler } from 'react-native'

import { HOLD_MOVES, type HoldMove, type Nudge, holdDelayOf, holdMoveOf } from '@/item/ratingSheet'

// A key held down, and the timer that moves the number again.
type Hold = { nudge: Nudge; timer: ReturnType<typeof setTimeout> }

// A held key's next step: which way, and how many it has taken.
type Nudging = { by: Nudge; repeats: number }

type UseHeldNudgeProps = {
  // Whether Left and Right move the number now, or move the focus as everywhere else.
  isListening: boolean
  // Moves the number one step. A held key calls it again and again, so it reads the number as it then is.
  onNudge: (by: Nudge) => void
}

/**
 * Left and Right moving a number one step a press, and faster the longer one is held. Answers
 * what ends a hold, for a number that loses the focus with the key still down.
 */
export const useHeldNudge = ({ isListening, onNudge }: UseHeldNudgeProps): (() => void) => {
  const hold = useRef<Hold | null>(null)

  const stopHold = () => {
    if (hold.current !== null) clearTimeout(hold.current.timer)
    hold.current = null
  }

  const keepNudging = ({ by, repeats }: Nudging) => {
    const timer = setTimeout(() => {
      onNudge(by)
      keepNudging({ by, repeats: repeats + 1 })
    }, holdDelayOf(repeats))
    hold.current = { nudge: by, timer }
  }

  const answer = (move: HoldMove) => {
    switch (move.move) {
      case HOLD_MOVES.start:
        stopHold()
        onNudge(move.nudge)
        keepNudging({ by: move.nudge, repeats: 0 })
        return
      case HOLD_MOVES.tap:
        onNudge(move.nudge)
        return
      case HOLD_MOVES.stop:
        stopHold()
        return
      case HOLD_MOVES.none:
        return
      default: {
        const unreachable: never = move
        throw new Error(`No answer for the press ${JSON.stringify(unreachable)}`)
      }
    }
  }

  useTVEventHandler(({ eventType, eventKeyAction }) => {
    if (!isListening) return
    answer(holdMoveOf({ eventType, eventKeyAction, held: hold.current?.nudge ?? null }))
  })

  useEffect(
    () => () => {
      if (hold.current !== null) clearTimeout(hold.current.timer)
    },
    [],
  )

  return stopHold
}
