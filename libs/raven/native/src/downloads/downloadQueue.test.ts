import { describe, expect, it } from 'bun:test'

import { createDownloadQueue } from '@/downloads/downloadQueue'

type Job = { key: string; gate: Promise<void> }

type QueueOfProps = { jobs: readonly Job[]; workers: number }

// A queue over `jobs`, claimed in order, each fetch waiting on its job's gate.
const queueOf = ({ jobs, workers }: QueueOfProps) => {
  const waiting = [...jobs]
  const fetched: string[] = []
  const signals = new Map<string, AbortSignal>()
  const queue = createDownloadQueue<Job, string>({
    device: 'unconfigured',
    workers,
    keyOf: (job) => job.key,
    claimNext: () => waiting.shift() ?? null,
    fetchOne: async ({ entry, device, signal }) => {
      signals.set(entry.key, signal)
      await entry.gate
      fetched.push(`${entry.key}@${device}`)
    },
  })
  return { queue, waiting, fetched, signals }
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('createDownloadQueue', () => {
  it('runs as many workers as it is given, each taking the next entry, and drains', async () => {
    const gates = [0, 1, 2].map(() => Promise.withResolvers<void>())
    const { queue, fetched } = queueOf({
      jobs: gates.map(({ promise }, index) => ({ key: `job${index}`, gate: promise })),
      workers: 2,
    })
    queue.configure('disk')
    const drained = queue.start()
    await tick()
    expect(queue.state.getState().running).toBe(2)
    gates.forEach(({ resolve }) => resolve())
    await drained
    expect(fetched.toSorted()).toEqual(['job0@disk', 'job1@disk', 'job2@disk'])
    expect(queue.state.getState().running).toBe(0)
  })

  it('lets an entry queued while a worker runs join that run, and starts no second worker', async () => {
    const first = Promise.withResolvers<void>()
    const { queue, waiting, fetched } = queueOf({
      jobs: [{ key: 'first', gate: first.promise }],
      workers: 1,
    })
    const drained = queue.start()
    waiting.push({ key: 'later', gate: Promise.resolve() })
    expect(queue.start()).toBe(drained)
    first.resolve()
    await drained
    expect(fetched).toEqual(['first@unconfigured', 'later@unconfigured'])
  })

  it('aborts the running fetches it is told to', async () => {
    const gate = Promise.withResolvers<void>()
    const { queue, signals } = queueOf({ jobs: [{ key: 'job', gate: gate.promise }], workers: 1 })
    const drained = queue.start()
    await tick()
    queue.abort(['job'])
    expect(signals.get('job')?.aborted).toBe(true)
    gate.resolve()
    await drained
  })

  it('stamps each queuing with a number of its own', () => {
    const { queue } = queueOf({ jobs: [], workers: 1 })
    expect([queue.nextStamp(), queue.nextStamp()]).toEqual([1, 2])
  })
})
