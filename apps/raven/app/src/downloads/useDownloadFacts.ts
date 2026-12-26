import { useEffect, useState } from 'react'

import type { DownloadFacts } from '@/downloads/downloadsPage'
import { useShowsLocked } from '@/downloads/useShowsLocked'
import type { AppQueries } from '@/queries/useAppQueries'
import { useDownloadProgress } from '@/stores/downloadProgress'
import { useDownloadQueue, useDownloads } from '@/stores/downloads'

// How often a page of downloads reads the clock again while something downloads.
const TICK_MS = 1000

// The clock, read again every second while `isTicking`, so a quiet download's speed goes.
const useClock = (isTicking: boolean): number => {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (!isTicking) return undefined
    const timer = setInterval(() => setNow(Date.now()), TICK_MS)
    return () => clearInterval(timer)
  }, [isTicking])
  return now
}

type UseDownloadFactsProps = { session: AppQueries }

// The downloads as they stand now, for a page that lists this server's: read again as bytes come in.
export const useDownloadFacts = ({ session }: UseDownloadFactsProps): DownloadFacts => {
  const entries = useDownloads((state) => state.entries)
  const readings = useDownloadProgress((state) => state.readings)
  const samples = useDownloadProgress((state) => state.samples)
  const isRunning = useDownloadQueue((state) => state.running > 0)
  const isUnlocked = useShowsLocked({ session })
  const now = useClock(isRunning)
  return { entries, serverId: session.server.id, isUnlocked, readings, samples, now }
}
