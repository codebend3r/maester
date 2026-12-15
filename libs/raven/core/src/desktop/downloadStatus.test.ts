import { describe, expect, it } from 'bun:test'
import { DOWNLOAD_STATUS_KINDS } from '@/desktop/downloads'
import {
  FAIL_REASONS,
  PAUSE_REASONS,
  advancedFrom,
  bytesOf,
  failedWith,
  isUnderWay,
  pausedFor,
  resumedFrom,
  settledFrom,
  startedFrom,
} from '@/desktop/downloadStatus'

const QUEUED = { kind: DOWNLOAD_STATUS_KINDS.queued } as const
const READY = { kind: DOWNLOAD_STATUS_KINDS.ready } as const
const FETCHING = { kind: DOWNLOAD_STATUS_KINDS.downloading, bytes: 4 } as const
const GONE = { reason: FAIL_REASONS.gone } as const

describe('a kept download status', () => {
  it('holds nothing queued, the whole size ready, and its bytes otherwise', () => {
    expect(bytesOf({ status: QUEUED, size: 10 })).toBe(0)
    expect(bytesOf({ status: READY, size: 10 })).toBe(10)
    expect(bytesOf({ status: FETCHING, size: 10 })).toBe(4)
  })

  it('is under way while it waits its turn or fetches', () => {
    expect(isUnderWay({ status: QUEUED })).toBe(true)
    expect(isUnderWay({ status: FETCHING })).toBe(true)
    expect(isUnderWay({ status: READY })).toBe(false)
  })

  it('starts only from the queue, and advances only while it fetches and the bytes moved', () => {
    expect(startedFrom(QUEUED)).toEqual({ kind: DOWNLOAD_STATUS_KINDS.downloading, bytes: 0 })
    expect(startedFrom(READY)).toBe(READY)
    expect(advancedFrom({ status: FETCHING, bytes: 6 })).toEqual({ ...FETCHING, bytes: 6 })
    expect(advancedFrom({ status: FETCHING, bytes: 4 })).toBe(FETCHING)
    expect(advancedFrom({ status: QUEUED, bytes: 6 })).toBe(QUEUED)
  })

  it('pauses and fails keeping its bytes, and a ready file stays ready', () => {
    expect(pausedFor({ status: FETCHING, size: 10, reason: PAUSE_REASONS.viewer })).toEqual({
      kind: DOWNLOAD_STATUS_KINDS.paused,
      bytes: 4,
      reason: PAUSE_REASONS.viewer,
    })
    expect(failedWith({ status: FETCHING, size: 10, failure: GONE })).toEqual({
      ...GONE,
      kind: DOWNLOAD_STATUS_KINDS.failed,
      bytes: 4,
    })
    expect(failedWith({ status: READY, size: 10, failure: GONE })).toBe(READY)
  })

  it('goes back in the queue once resumed or cut off on its way, and stands otherwise', () => {
    const paused = pausedFor({ status: FETCHING, size: 10, reason: PAUSE_REASONS.noSpace })
    expect(resumedFrom(paused)).toEqual(QUEUED)
    expect(resumedFrom(READY)).toBe(READY)
    expect(settledFrom(FETCHING)).toEqual(QUEUED)
    expect(settledFrom(paused)).toBe(paused)
  })
})
