import { type SpeedSample, speedLabelOf, totalSpeed } from '@raven/core'
import { type DownloadReading, keyOfEntry } from '@raven/native/headless'

import { DOWNLOAD_COPY } from '@/downloads/copy'
import {
  DOWNLOAD_STATES,
  DOWNLOAD_WAYS,
  type DownloadEntry,
  type UnderwayStatus,
} from '@/downloads/downloadEntries'

type PercentOfProps = { done: number; total: number }

// How far `done` is through `total`, as a whole percent; 0 while the total is unknown.
export const percentOf = ({ done, total }: PercentOfProps): number =>
  total > 0 ? Math.min(100, Math.floor((done / total) * 100)) : 0

type SpeedTextOfProps = {
  entries: readonly DownloadEntry[]
  samples: Readonly<Record<string, SpeedSample>>
  now: number
}

// How fast these downloads come in together, "12.4 MB/s"; null while none is moving.
export const speedTextOf = ({ entries, samples, now }: SpeedTextOfProps): string | null => {
  const moving = entries.flatMap((entry) => {
    const sample = samples[keyOfEntry(entry)]
    return sample === undefined ? [] : [sample]
  })
  return speedLabelOf(totalSpeed({ samples: moving, now }))
}

const say = (...parts: readonly string[]): string => parts.join(DOWNLOAD_COPY.separator)

type QueuedStatus = Extract<UnderwayStatus, { state: typeof DOWNLOAD_STATES.queued }>

type StandingOfProps = { status: QueuedStatus; way: DownloadEntry['way'] }

// Where the server stands with a queued download.
type Standing = {
  text: string
  // Whether nothing but its turn is left.
  isReady: boolean
  // Whether the server has begun its copy, which a download further back says too.
  hasCopy: boolean
}

const standingOf = ({ status, way }: StandingOfProps): Standing => {
  if (way !== DOWNLOAD_WAYS.copy) {
    return { text: DOWNLOAD_COPY.noConversion, isReady: true, hasCopy: false }
  }
  const preparing = status.preparing ?? null
  if (preparing === null) {
    return { text: DOWNLOAD_COPY.needsConversion, isReady: false, hasCopy: false }
  }
  if (preparing >= 1) return { text: DOWNLOAD_COPY.converted, isReady: true, hasCopy: true }
  const percent = percentOf({ done: preparing, total: 1 })
  return { text: DOWNLOAD_COPY.converting(percent), isReady: false, hasCopy: true }
}

type QueuedTextOfProps = StandingOfProps & { isNext: boolean }

/**
 * A queued download's words: its place, then where the server stands with it. The next one
 * always says whether it can start: "Ready next · No conversion needed", "Ready next ·
 * Converted", "Next · Converting on server 42%", or "Next · Needs conversion" before the
 * server's first answer. One further back says "Queued", and its copy's progress once it has any.
 */
const queuedTextOf = ({ status, way, isNext }: QueuedTextOfProps): string => {
  const { text, isReady, hasCopy } = standingOf({ status, way })
  if (isNext) return say(isReady ? DOWNLOAD_COPY.readyNext : DOWNLOAD_COPY.next, text)
  return hasCopy ? say(DOWNLOAD_COPY.queued, text) : DOWNLOAD_COPY.queued
}

type UnderwayTextOfProps = {
  status: UnderwayStatus
  way: DownloadEntry['way']
  // Whether it is first in the queue, behind the one coming in.
  isNext: boolean
  reading: DownloadReading | undefined
}

// How far one download on its way has come: queued, the server's copy's percent, or its own.
export const underwayTextOf = ({ status, way, isNext, reading }: UnderwayTextOfProps): string => {
  switch (status.state) {
    case DOWNLOAD_STATES.preparing:
      return DOWNLOAD_COPY.converting(percentOf({ done: status.progress, total: 1 }))
    case DOWNLOAD_STATES.downloading:
      return DOWNLOAD_COPY.downloading(
        percentOf({ done: reading?.bytes ?? 0, total: reading?.total ?? 0 }),
      )
    case DOWNLOAD_STATES.queued:
      return queuedTextOf({ status, way, isNext })
    default: {
      const unknown: never = status
      return unknown
    }
  }
}
