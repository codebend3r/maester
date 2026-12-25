import { type DownloadReading, keyOfEntry } from '@raven/native/headless'
import { create } from 'zustand'

import {
  DOWNLOAD_STATUSES,
  type DownloadEntry,
  type DownloadsValues,
  estimateOf,
  isDone,
  isUnderway,
} from '@/downloads/downloadEntries'

/**
 * How far each track of the downloads now running has come, by `keyOfEntry`: its bytes in and
 * its whole size. A track that has landed keeps its reading, whole, until nothing is on its way,
 * so the queue can say how much of it is done.
 */
type DownloadReadings = Readonly<Record<string, DownloadReading>>

type DownloadProgressState = { readings: DownloadReadings }

/**
 * Apart from `useDownloads`, which saves itself to the device each time it changes: these change
 * many times a second, and mean nothing once the app has stopped.
 */
export const useDownloadProgress = create<DownloadProgressState>()(() => ({ readings: {} }))

const PERCENT = 100

// How much of a reading is in, from 0 to 1.
export const shareOf = (reading: DownloadReading | undefined): number =>
  reading === undefined || reading.total <= 0 ? 0 : Math.min(1, reading.bytes / reading.total)

export const percentOf = (share: number): number => Math.floor(share * PERCENT)

type NoteReadingProps = { entry: DownloadEntry; reading: DownloadReading }

/**
 * Takes in how far a track has come, its size estimated where the server has not said it. Kept
 * only once its whole percent moves, so a fast download redraws nothing it does not change.
 */
export const noteReading = ({ entry, reading: { bytes, total } }: NoteReadingProps): void => {
  const key = keyOfEntry(entry)
  const reading = { bytes, total: total > 0 ? total : estimateOf([entry.track]) }
  const { readings } = useDownloadProgress.getState()
  const held = readings[key]
  if (held !== undefined && percentOf(shareOf(held)) === percentOf(shareOf(reading))) return
  useDownloadProgress.setState({ readings: { ...readings, [key]: reading } })
}

type SettleReadingProps = {
  // The track whose fetch ended.
  entry: DownloadEntry
  // The entries as the store holds them since: the track whole, failed, or gone.
  entries: DownloadsValues['entries']
}

// Ends a track's reading, whole or gone, and every reading once nothing is on its way.
export const settleReading = ({ entry, entries }: SettleReadingProps): void => {
  if (!Object.values(entries).some(isUnderway)) {
    useDownloadProgress.setState({ readings: {} })
    return
  }
  const key = keyOfEntry(entry)
  const landed = entries[key]
  const { [key]: _ended, ...rest } = useDownloadProgress.getState().readings
  const whole =
    landed !== undefined && isDone(landed)
      ? { [key]: { bytes: landed.bytes, total: landed.bytes } }
      : {}
  useDownloadProgress.setState({ readings: { ...rest, ...whole } })
}

type ArrivingOfProps = Pick<DownloadsValues, 'entries'> & {
  readings: DownloadReadings
  // The tracks asked about, by `downloadKeyOf`.
  keys: readonly string[]
}

// What is in of the tracks among `keys` coming down now, counted in tracks: 0.5 for half of one.
export const arrivingOf = ({ entries, readings, keys }: ArrivingOfProps): number =>
  keys
    .filter((key) => entries[key]?.status === DOWNLOAD_STATUSES.downloading)
    .reduce((sum, key) => sum + shareOf(readings[key]), 0)

// A track still to land: every status but done.
export type QueuedEntry = DownloadEntry & {
  status: Exclude<DownloadEntry['status'], typeof DOWNLOAD_STATUSES.done>
}

const isQueuedEntry = (entry: DownloadEntry): entry is QueuedEntry => !isDone(entry)

type QueueOfProps = Pick<DownloadsValues, 'entries'> & { serverId: string }

// The tracks from `serverId` still to land, in the order they come down: on their way, waiting or failed.
export const downloadQueueOf = ({ entries, serverId }: QueueOfProps): QueuedEntry[] =>
  Object.values(entries)
    .filter((entry) => entry.serverId === serverId)
    .filter(isQueuedEntry)

type QueueSummaryOfProps = QueueOfProps & { readings: DownloadReadings }

type QueueSummary = {
  // How many tracks of the running downloads have landed, and how many there are.
  done: number
  total: number
  // Their bytes in, and what all of them will take.
  reading: DownloadReading
}

// How far the running downloads from `serverId` have come, all together.
export const queueSummaryOf = ({
  entries,
  readings,
  serverId,
}: QueueSummaryOfProps): QueueSummary => {
  const running = Object.values(entries).filter(
    (entry) =>
      entry.serverId === serverId &&
      (isUnderway(entry) || (isDone(entry) && readings[keyOfEntry(entry)] !== undefined)),
  )
  const read = running.map(
    (entry) => readings[keyOfEntry(entry)] ?? { bytes: 0, total: estimateOf([entry.track]) },
  )
  return {
    done: running.filter(isDone).length,
    total: running.length,
    reading: {
      bytes: read.reduce((sum, { bytes }) => sum + bytes, 0),
      total: read.reduce((sum, { total }) => sum + total, 0),
    },
  }
}
