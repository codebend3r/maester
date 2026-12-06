export const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms))

// How long a poll rests between two reads.
const POLL_MS = 500

type UntilProps<T> = {
  read: () => Promise<T>
  isDone: (value: T) => boolean
  timeoutMs: number
}

/**
 * Reads until `isDone` says the value is the one waited for, or time runs out. It answers the
 * last value read either way, so the flow's own `expect` says what was wrong with it.
 */
export const until = async <T>({ read, isDone, timeoutMs }: UntilProps<T>): Promise<T> => {
  const deadline = Date.now() + timeoutMs
  const next = async (): Promise<T> => {
    const value = await read()
    if (isDone(value) || Date.now() >= deadline) return value
    await sleep(POLL_MS)
    return next()
  }
  return next()
}
