type GatheredProps = {
  run: () => void
  // The least time between two runs, in milliseconds.
  every: number
}

export type Gathered = {
  call: () => void
  // Drops a run still owed.
  stop: () => void
}

/**
 * Runs `run` at once on the first call, and gathers the calls made within `every` of a run
 * into one more run once that has passed, so a burst costs a run at each end and one per
 * `every` between.
 */
export const gathered = ({ run, every }: GatheredProps): Gathered => {
  let quiet: ReturnType<typeof setTimeout> | null = null
  let isOwed = false
  const call = (): void => {
    if (quiet !== null) {
      isOwed = true
      return
    }
    run()
    quiet = setTimeout(() => {
      quiet = null
      if (!isOwed) return
      isOwed = false
      call()
    }, every)
  }
  const stop = (): void => {
    if (quiet !== null) clearTimeout(quiet)
    quiet = null
    isOwed = false
  }
  return { call, stop }
}
