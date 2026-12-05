import { describe, expect, it } from 'vitest'
import type { DownloadRequests } from '@/requests/downloadRequests'
import { SWEEP_MS } from '@/requests/downloadRequests'
import { FIRST_SWEEP_MS, RequestSweep } from '@/requests/requestSweep'
import { manualClock } from '@/test/clock'

type Sweeps = { count: number; answer: () => Promise<void> }

// Lets a sweep's promise chain run, so its next sweep is scheduled.
const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

const sweeperOf = (sweeps: Sweeps): Pick<DownloadRequests, 'sweep'> => ({
  sweep: () => {
    sweeps.count += 1
    return sweeps.answer()
  },
})

describe('request sweep', () => {
  it('sweeps a minute after it starts, then every few hours, a failed sweep included', async () => {
    const time = manualClock()
    const sweeps: Sweeps = { count: 0, answer: () => Promise.reject(new Error('down')) }
    const sweep = new RequestSweep(sweeperOf(sweeps), time.clock)
    sweep.onApplicationBootstrap()
    time.advance(FIRST_SWEEP_MS - 1)
    expect(sweeps.count).toBe(0)
    time.advance(1)
    expect(sweeps.count).toBe(1)
    await settle()
    sweeps.answer = () => Promise.resolve()
    time.advance(SWEEP_MS)
    expect(sweeps.count).toBe(2)
    await settle()
    time.advance(SWEEP_MS)
    expect(sweeps.count).toBe(3)
  })

  it('stops sweeping once it is told to stop, a sweep under way scheduling none after it', async () => {
    const time = manualClock()
    const held: { finish: () => void } = { finish: () => undefined }
    const sweeps: Sweeps = {
      count: 0,
      answer: () =>
        new Promise<void>((resolve) => {
          held.finish = resolve
        }),
    }
    const sweep = new RequestSweep(sweeperOf(sweeps), time.clock)
    sweep.onApplicationBootstrap()
    time.advance(FIRST_SWEEP_MS)
    sweep.onModuleDestroy()
    held.finish()
    await settle()
    expect(time.pending()).toBe(0)
  })
})
