import { type StoreApi, createStore } from 'zustand/vanilla'

import { IGNORED } from '@/lib/ignore'

// What a screen reads of a queue: the device it fetches with, and how many workers run now.
export type DownloadQueueState<Device> = {
  device: Device
  running: number
}

export type QueueFetchProps<Entry, Device> = {
  entry: Entry
  device: Device
  // Aborted when the download is let go of through `abort` or `abortAll`.
  signal: AbortSignal
}

export type DownloadQueueProps<Entry, Device> = {
  // The device until `configure` hands over the real one.
  device: Device
  // How many entries fetch at once.
  workers: number
  keyOf: (entry: Entry) => string
  /**
   * The next entry to fetch, already marked under way in its store so no other worker takes
   * it; null when nothing is queued.
   */
  claimNext: () => Entry | null
  // Fetches one claimed entry and settles it in its store.
  fetchOne: (props: QueueFetchProps<Entry, Device>) => Promise<void>
}

export type DownloadQueue<Device> = {
  state: StoreApi<DownloadQueueState<Device>>
  configure: (device: Device) => void
  deviceOf: () => Device
  // Starts workers up to `workers`; resolves once the queue has emptied.
  start: () => Promise<void>
  // Aborts the running fetches of `keys`.
  abort: (keys: readonly string[]) => void
  abortAll: () => void
  // How many times anything was queued, counted up, which stamps each queuing with its own.
  nextStamp: () => number
}

/**
 * The engine both downloads stores run on: the workers that take queued entries one after
 * another, the abort controller of each running fetch, the device they fetch with, and the
 * stamp each queuing carries. The store keeps the entries and their owner; it says which entry
 * is next (`claimNext`) and how one is fetched (`fetchOne`).
 */
export const createDownloadQueue = <Entry, Device>({
  device,
  workers,
  keyOf,
  claimNext,
  fetchOne,
}: DownloadQueueProps<Entry, Device>): DownloadQueue<Device> => {
  const state = createStore<DownloadQueueState<Device>>()(() => ({ device, running: 0 }))
  const controllers = new Map<string, AbortController>()
  let stamp = 0
  // Every worker started, settled once each has found the queue empty.
  let drained: Promise<void> = Promise.resolve()

  // A worker leaves in the same turn it finds the queue empty, so a `start` never counts on one that has.
  const leave = (): void => state.setState((now) => ({ running: now.running - 1 }))

  const runQueue = async (): Promise<void> => {
    const next = claimNext()
    if (next === null) {
      leave()
      return
    }
    const key = keyOf(next)
    const controller = new AbortController()
    controllers.set(key, controller)
    try {
      await fetchOne({ entry: next, device: state.getState().device, signal: controller.signal })
    } catch (error) {
      leave()
      throw error
    } finally {
      if (controllers.get(key) === controller) controllers.delete(key)
    }
    return runQueue()
  }

  const worker = (): Promise<void> => {
    state.setState((now) => ({ running: now.running + 1 }))
    return runQueue()
  }

  return {
    state,
    configure: (configured) => state.setState({ device: configured }),
    deviceOf: () => state.getState().device,
    start: () => {
      const idle = Math.max(0, workers - state.getState().running)
      if (idle > 0) {
        const started = Array.from({ length: idle }, worker)
        drained = Promise.all([drained.catch(IGNORED), ...started]).then(IGNORED)
      }
      return drained
    },
    abort: (keys) => keys.forEach((key) => controllers.get(key)?.abort()),
    abortAll: () => controllers.forEach((controller) => controller.abort()),
    nextStamp: () => {
      stamp += 1
      return stamp
    },
  }
}
