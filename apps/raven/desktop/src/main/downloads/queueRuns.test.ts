import { describe, expect, it } from 'bun:test'
import { EMPTY_DOWNLOADS } from '@/main/downloads/downloadState'
import {
  advanceRun,
  createQueueRuns,
  hasAccess,
  RUN_STAGES,
  RUN_STEPS,
  runOf,
} from '@/main/downloads/queueRuns'
import { memoryStore } from '@/main/test/memoryStore'

const ID = '0f8fad5b-d9cb-469f-a165-70867728950e'

describe('advanceRun', () => {
  const starting = { stage: RUN_STAGES.starting, bytes: 4 }

  it('claims room from the bytes the space check counted, then fetches once it has its ticket', () => {
    const claimed = advanceRun({ run: starting, step: { step: RUN_STEPS.claimed, bytes: 6 } })
    expect(claimed).toEqual({ stage: RUN_STAGES.claimed, bytes: 6 })
    expect(advanceRun({ run: claimed, step: { step: RUN_STEPS.accessed } })).toEqual({
      stage: RUN_STAGES.fetching,
      bytes: 6,
    })
  })

  it('counts what the part holds: measured, then each chunk written, and none once emptied', () => {
    const fetching = { stage: RUN_STAGES.fetching, bytes: 0 }
    const measured = advanceRun({ run: fetching, step: { step: RUN_STEPS.measured, bytes: 10 } })
    expect(measured).toEqual({ stage: RUN_STAGES.fetching, bytes: 10 })
    const wrote = advanceRun({ run: measured, step: { step: RUN_STEPS.wrote, bytes: 5 } })
    expect(wrote).toEqual({ stage: RUN_STAGES.fetching, bytes: 15 })
    expect(advanceRun({ run: wrote, step: { step: RUN_STEPS.truncated } })).toEqual({
      stage: RUN_STAGES.fetching,
      bytes: 0,
    })
  })
})

describe('createQueueRuns', () => {
  const setup = () => createQueueRuns(memoryStore(EMPTY_DOWNLOADS))

  it('claims no room before the space check, and what the part still lacks after it', () => {
    const runs = setup()
    runs.track({
      downloadId: ID,
      size: 100,
      bytes: 30,
      isRetryAfterOutage: false,
      done: Promise.resolve(),
    })
    expect(runs.claimed()).toBe(0)
    runs.advance({ downloadId: ID, step: { step: RUN_STEPS.claimed, bytes: 30 } })
    expect(runs.claimed()).toBe(70)
    runs.advance({ downloadId: ID, step: { step: RUN_STEPS.wrote, bytes: 20 } })
    expect(runs.claimed()).toBe(50)
    expect(runs.bytesOf(ID)).toBe(50)
  })

  it('says a run has access only once it read its ticket', () => {
    const runs = setup()
    runs.track({
      downloadId: ID,
      size: 1,
      bytes: 0,
      isRetryAfterOutage: false,
      done: Promise.resolve(),
    })
    runs.advance({ downloadId: ID, step: { step: RUN_STEPS.claimed, bytes: 0 } })
    expect(runs.idsOf(hasAccess)).toEqual([])
    runs.advance({ downloadId: ID, step: { step: RUN_STEPS.accessed } })
    expect(runs.idsOf(hasAccess)).toEqual([ID])
  })

  it('keeps the outage mark of the run it was tracked with, and none for an unknown id', () => {
    const runs = setup()
    runs.track({
      downloadId: ID,
      size: 1,
      bytes: 0,
      isRetryAfterOutage: true,
      done: Promise.resolve(),
    })
    expect(runs.isAfterOutage(ID)).toBe(true)
    runs.drop(ID)
    expect(runs.isAfterOutage(ID)).toBe(false)
    expect(runs.bytesOf(ID)).toBe(0)
  })

  it('aborts the picked run and settles once it let go', async () => {
    const runs = setup()
    const signal = runs.track({
      downloadId: ID,
      size: 1,
      bytes: 0,
      isRetryAfterOutage: false,
      done: Promise.resolve(),
    })
    await runs.stop(runOf(ID))
    expect(signal.aborted).toBe(true)
  })
})
