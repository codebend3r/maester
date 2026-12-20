import { type MediaItem, formatRuntime, progressOf } from '@raven/core'

export const UNDER_WAY_COPY = {
  timeLeft: (left: string) => `${left} left`,
} as const

// How far through a video the viewer is, 0 to 1; nothing once it is watched.
export const underWayOf = (media: MediaItem): number => (media.watched ? 0 : progressOf(media))

// How much of a video under way is left, "34m left"; null for one not started or watched.
export const timeLeftOf = (media: MediaItem): string | null => {
  const left = formatRuntime((media.duration ?? 0) - media.position)
  return underWayOf(media) > 0 && left ? UNDER_WAY_COPY.timeLeft(left) : null
}
