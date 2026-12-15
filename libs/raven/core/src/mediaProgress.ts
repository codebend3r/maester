import type { MediaItem } from '@/contract'

// How far through the video playback stopped, as a fraction for the resume line.
export const progressOf = (media: MediaItem): number =>
  media.duration != null && media.duration > 0 && media.position > 0
    ? Math.min(1, media.position / media.duration)
    : 0

/**
 * How far a video under way got, as the whole percentage its Watched mark reads: 0 once it is
 * watched, before it starts, and while it rounds to nothing.
 */
export const underWayPercentOf = (media: MediaItem): number =>
  media.watched ? 0 : Math.round(progressOf(media) * 100)

/**
 * What is left of a video from where playback stopped, in whole minutes, as
 * "62 min left"; null for one not started. A last few seconds round up to a
 * minute rather than down to none.
 */
export const timeLeftOf = (media: MediaItem): string | null => {
  const progress = progressOf(media)
  if (progress <= 0 || progress >= 1 || media.duration == null) return null
  const minutes = Math.max(1, Math.round((media.duration - media.position) / 60))
  return `${minutes} min left`
}

// How near a known end a stopped video starts over rather than resumes, in seconds.
const RESUME_MARGIN_S = 10

type ResumeAtForProps = { at: number; media: MediaItem }

/**
 * Where a video starts: at `at` when a caller names a spot past 0, else where it last stopped,
 * and from the top when that is 0 or within the last 10 seconds of a known end.
 */
export const resumeAtFor = ({ at, media }: ResumeAtForProps): number => {
  const from = at > 0 ? at : media.position
  if (from <= 0) return 0
  if (media.duration !== null && from >= media.duration - RESUME_MARGIN_S) return 0
  return from
}

type IsBarelyStartedProps = { position: number; duration: number | null }

/**
 * Whether `position` is the first few seconds of a video (5s, or 5% of a short clip): a
 * misclick rather than a place to come back to, so no spot is kept for it.
 */
export const isBarelyStarted = ({ position, duration }: IsBarelyStartedProps): boolean =>
  position < Math.min(5, (duration ?? 100) * 0.05)
