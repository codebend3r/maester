import { type MediaItem, formatRuntime, progressOf, underWayPercentOf } from '@raven/core'

import { VEGA_COPY } from '@/copy'

// How far a video stopped part way got, from 0 to 1; null once watched, or before it started.
export const progressIn = (media: MediaItem | undefined): number | null => {
  if (media === undefined || media.watched) return null
  const progress = progressOf(media)
  return progress > 0 ? progress : null
}

/**
 * How far a video under way got as a whole percentage, which its Watched mark reads; null for
 * one not under way, and for one stopped so early that it rounds to nothing.
 */
export const percentIn = (media: MediaItem | undefined): number | null => {
  const percent = media === undefined ? 0 : underWayPercentOf(media)
  return percent > 0 ? percent : null
}

// How much of a video under way is left, "34m left"; null for one not started or watched.
export const timeLeftIn = (media: MediaItem): string | null => {
  const left = formatRuntime((media.duration ?? 0) - media.position)
  return progressIn(media) !== null && left !== null ? VEGA_COPY.timeLeft(left) : null
}
