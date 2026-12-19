import type { Marker } from '@raven/core'
import { useEffect, useEffectEvent } from 'react'

// How long a viewer stays on a title before its video is readied, so one scrolled past costs the server nothing.
export const WARM_DELAY_MS = 1_500

// A video to ready: its id, and the spot its Play opens at (null for where it last stopped).
export type WarmTarget = { mediaId: number; at: number | null }

// Readies `target` as the host plays it; never rejects.
export type WarmUp = (target: WarmTarget) => Promise<void>

type UseWarmUpProps = {
  // The video Play would open now; null while there is none, or it is not to be readied.
  target: WarmTarget | null
  warm: WarmUp
}

/**
 * Readies the video Play would open once it has stood `WARM_DELAY_MS`, once for each target, so
 * the press starts at once: the host's `warm` reads where it plays from and has the server start
 * converting, held for the player. A target that changes or goes before then readies nothing;
 * one already readied is left to the server, which ends a session nobody plays.
 */
export const useWarmUp = ({ target, warm }: UseWarmUpProps): void => {
  const mediaId = target?.mediaId ?? null
  const at = target?.at ?? null
  const ready = useEffectEvent((readied: WarmTarget) => {
    warm(readied).catch(() => undefined)
  })
  useEffect(() => {
    if (mediaId === null) return undefined
    const timer = setTimeout(() => ready({ mediaId, at }), WARM_DELAY_MS)
    return () => clearTimeout(timer)
  }, [mediaId, at])
}

// How far from its end a video with no known credits readies what plays next.
export const WARM_BEFORE_END_S = 60

type IsAtCreditsProps = {
  time: number
  // The video's length; null while unknown, when nothing is readied.
  duration: number | null
  credits: Marker | null
}

/**
 * Whether a video has reached its credits, where the player readies what plays next: from the
 * credits' start, or `WARM_BEFORE_END_S` before the end when none are known.
 */
export const isAtCreditsOf = ({ time, duration, credits }: IsAtCreditsProps): boolean => {
  if (credits !== null) return time >= credits.start
  return duration !== null && duration > 0 && time >= duration - WARM_BEFORE_END_S
}
