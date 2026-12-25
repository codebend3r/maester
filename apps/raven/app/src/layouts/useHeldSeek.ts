import { HOLD_TICK_MS, type Hold, runHold, startHold } from '@raven/core'
import { type TVRemoteEvent } from 'react-native'
import { useEffect, useState } from 'react'

import type { Transport } from '@/layouts/playerKit'
import { heldSeekOf, releasedWayOf } from '@/layouts/remoteKeys'

type UseHeldSeekProps = { transport: Transport | null }

type RespondProps = {
  event: TVRemoteEvent
  // Whether a left or right held from here runs the playhead (`canHoldAt`).
  canHold: boolean
}

/**
 * Holding left or right on the d-pad: while the key is down the playhead runs, from 2× up to 6×
 * the longer it is held, and the video seeks there once as the key comes up. `respond` takes a
 * remote event and says whether it was a hold's, as every event is while one runs, so no other key
 * seeks or plays under it; `transport` is the one to draw, its position the hold's while one runs;
 * and `hold` is the one running, null with none, which the chrome shows and holds the picture
 * still for. Neither touches the viewer's own play or pause, so the video plays on from there if
 * it was playing and shows the new frame if it was paused.
 */
export const useHeldSeek = ({ transport }: UseHeldSeekProps) => {
  const [hold, setHold] = useState<Hold | null>(null)
  const isHolding = hold !== null
  const duration = transport?.duration ?? null

  useEffect(() => {
    if (!isHolding) return undefined
    const ticker = setInterval(() => {
      const now = Date.now()
      setHold((was) => was && runHold({ hold: was, now, duration }))
    }, HOLD_TICK_MS)
    return () => clearInterval(ticker)
  }, [isHolding, duration])

  const respond = ({ event, canHold }: RespondProps): boolean => {
    if (hold !== null) {
      // A short press of the same key ends it too, for a release the system never sent.
      if (releasedWayOf(event) !== hold.direction) return true
      // The video may have gone while the key was down; the hold ends all the same.
      transport?.onSeek(hold.at)
      setHold(null)
      return true
    }
    const held = heldSeekOf(event)
    if (transport === null || !held?.isDown || !canHold) return false
    setHold(startHold({ direction: held.direction, at: transport.position, now: Date.now() }))
    return true
  }

  const shown =
    transport === null || hold === null
      ? transport
      : // Select on the line answers there, not through `respond`, so it is quieted here.
        { ...transport, position: hold.at, onTogglePlay: () => undefined }
  return { respond, transport: shown, hold }
}
