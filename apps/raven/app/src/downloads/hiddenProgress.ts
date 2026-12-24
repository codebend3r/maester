import type { SpeedSample } from '@raven/core'
import { type DownloadReading, keyOfEntry } from '@raven/native/headless'

import { DOWNLOAD_COPY } from '@/downloads/copy'
import {
  DOWNLOAD_KINDS,
  type DownloadEntry,
  bytesOf,
  isDone,
  isUnderway,
} from '@/downloads/downloadEntries'
import { percentOf, speedTextOf } from '@/downloads/downloadStatusText'
import { isVisible } from '@/downloads/downloadVisibility'

type HiddenProgressOfProps = {
  // Every download from the server, the hidden ones among them.
  entries: readonly DownloadEntry[]
  // Whether this device holds that server's PIN unlock, when nothing is hidden.
  isUnlocked: boolean
  readings: Readonly<Record<string, DownloadReading>>
  samples: Readonly<Record<string, SpeedSample>>
  now: number
}

type Share = { done: number; total: number }

const BITS_PER_BYTE = 8

// About how large a download is before it starts: a video's listed size, a track's from its bitrate.
const expectedSizeOf = (entry: DownloadEntry): number =>
  entry.kind === DOWNLOAD_KINDS.video
    ? entry.media.size
    : ((entry.track.duration ?? 0) * (entry.track.bitrate ?? 0)) / BITS_PER_BYTE

/**
 * What Downloads says while something from a locked library comes in: how far everything on its
 * way has come together, and how fast, with nothing that says what it is or how many there are;
 * null while nothing hidden is on its way. The percent counts what has finished since the oldest
 * of them was asked for, so it climbs over the whole run instead of starting over with each file.
 */
export const hiddenProgressOf = ({
  entries,
  isUnlocked,
  readings,
  samples,
  now,
}: HiddenProgressOfProps): string | null => {
  const underway = entries.filter(isUnderway)
  if (underway.every((entry) => isVisible({ entry, isUnlocked }))) return null
  const since = Math.min(...underway.map(({ addedAt }) => addedAt))
  const shareOf = (entry: DownloadEntry): Share => {
    if (isDone(entry)) return { done: bytesOf(entry), total: bytesOf(entry) }
    const reading = readings[keyOfEntry(entry)]
    const total = reading !== undefined && reading.total > 0 ? reading.total : expectedSizeOf(entry)
    return { done: Math.min(reading?.bytes ?? 0, total), total }
  }
  const { done, total } = entries
    .filter((entry) => isUnderway(entry) || (isDone(entry) && entry.addedAt >= since))
    .map(shareOf)
    .reduce((sum, share) => ({ done: sum.done + share.done, total: sum.total + share.total }), {
      done: 0,
      total: 0,
    })
  const speed = speedTextOf({ entries: underway, samples, now })
  return [DOWNLOAD_COPY.inProgress, DOWNLOAD_COPY.downloading(percentOf({ done, total })), speed]
    .filter((part) => part !== null)
    .join(DOWNLOAD_COPY.separator)
}
