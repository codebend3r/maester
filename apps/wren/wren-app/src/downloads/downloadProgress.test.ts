import { beforeEach, describe, expect, it } from 'bun:test'
import { keyOfEntry } from '@raven/native/headless'

import { DOWNLOAD_STATUSES, type DownloadEntry } from '@/downloads/downloadEntries'
import {
  arrivingOf,
  downloadQueueOf,
  noteReading,
  queueSummaryOf,
  settleReading,
  shareOf,
  useDownloadProgress,
} from '@/downloads/downloadProgress'
import { SERVER_ID, entryAt } from '@/test/downloadEntry'

const FIRST = entryAt({ id: 31, status: DOWNLOAD_STATUSES.downloading })
const SECOND = entryAt({ id: 32, status: DOWNLOAD_STATUSES.queued })

const entriesOf = (entries: readonly DownloadEntry[]) =>
  Object.fromEntries(entries.map((entry) => [keyOfEntry(entry), entry]))

const readings = () => useDownloadProgress.getState().readings

describe("the downloads' progress", () => {
  beforeEach(() => useDownloadProgress.setState({ readings: {} }))

  it('keeps a reading only as its whole percent moves', () => {
    noteReading({ entry: FIRST, reading: { bytes: 100, total: 1_000 } })
    const held = readings()
    noteReading({ entry: FIRST, reading: { bytes: 101, total: 1_000 } })
    expect(readings()).toBe(held)
    noteReading({ entry: FIRST, reading: { bytes: 110, total: 1_000 } })
    expect(shareOf(readings()[keyOfEntry(FIRST)])).toBe(0.11)
  })

  it('takes a size the server does not say from the length and bitrate', () => {
    // Twenty seconds at 900 kbps.
    noteReading({ entry: FIRST, reading: { bytes: 1_125_000, total: -1 } })
    expect(readings()[keyOfEntry(FIRST)]).toEqual({ bytes: 1_125_000, total: 2_250_000 })
  })

  it('takes a song that comes down as AAC to weigh what the AAC does', () => {
    // Twenty seconds at 256 kbps.
    noteReading({ entry: { ...FIRST, kbps: 256 }, reading: { bytes: 64_000, total: -1 } })
    expect(readings()[keyOfEntry(FIRST)]).toEqual({ bytes: 64_000, total: 640_000 })
  })

  it('counts a landed song until every one has landed, then starts afresh', () => {
    const landed = { ...FIRST, status: DOWNLOAD_STATUSES.done, bytes: 1_000 }
    const entries = entriesOf([landed, SECOND])
    settleReading({ entry: FIRST, entries })
    noteReading({ entry: SECOND, reading: { bytes: 500, total: 1_000 } })
    expect(queueSummaryOf({ entries, readings: readings(), serverId: SERVER_ID })).toEqual({
      done: 1,
      total: 2,
      reading: { bytes: 1_500, total: 2_000 },
    })
    expect(downloadQueueOf({ entries, serverId: SERVER_ID }).map(keyOfEntry)).toEqual([
      keyOfEntry(SECOND),
    ])

    settleReading({
      entry: SECOND,
      entries: entriesOf([landed, { ...SECOND, status: DOWNLOAD_STATUSES.done }]),
    })
    expect(readings()).toEqual({})
  })

  it('counts what is in of the songs coming down now, in songs', () => {
    noteReading({ entry: FIRST, reading: { bytes: 500, total: 1_000 } })
    const keys = [keyOfEntry(FIRST), keyOfEntry(SECOND)]
    expect(arrivingOf({ entries: entriesOf([FIRST, SECOND]), readings: readings(), keys })).toBe(
      0.5,
    )
  })

  it('drops the reading of a song that failed while others are on their way', () => {
    noteReading({ entry: FIRST, reading: { bytes: 500, total: 1_000 } })
    const failed = { ...FIRST, status: DOWNLOAD_STATUSES.failed }
    settleReading({ entry: FIRST, entries: entriesOf([failed, SECOND]) })
    expect(readings()).toEqual({})
  })
})
