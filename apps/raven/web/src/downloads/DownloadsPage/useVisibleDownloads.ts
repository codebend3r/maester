import type { DownloadView } from '@raven/core'
import { useQuery } from '@tanstack/react-query'
import { downloadsQueryOf, isInProgress } from '@/downloads/downloadsApi'
import type { DownloadsHost } from '@/downloads/host'
import { hasPrivateDownloads, visibleDownloadsOf } from '@/downloads/DownloadsPage/libraries'
import { lockQuery } from '@/lib/queries'
import { useDownloadsHost } from '@/stores/downloadsHost'

/**
 * The host's downloads the viewer may see now. Every download held stays inside this hook, so no
 * page can show, count or hint at a locked library's.
 */
export type VisibleDownloads = {
  // The ones the viewer may see, a private library's left out until the PIN is entered; null until read.
  visible: DownloadView[] | null
  error: Error | null
}

/**
 * The downloads of `host` a page shows, none where there is no host. Whether the PIN has been
 * entered is the server's answer alone: while it is on its way, or out of reach with no earlier
 * answer, a private library's downloads stay hidden, and an answer it gave before it went out of
 * reach stands. The lock is asked about only when a download is private, and nothing here opens the
 * PIN pad.
 */
export const useVisibleDownloadsOf = (host: DownloadsHost | null): VisibleDownloads => {
  const downloads = useQuery(downloadsQueryOf(host))
  const held = downloads.data?.downloads ?? null
  const lock = useQuery({ ...lockQuery, enabled: hasPrivateDownloads(held ?? []) })
  const isUnlocked = !!lock.data?.unlocked
  return {
    visible: held === null ? null : visibleDownloadsOf({ downloads: held, isUnlocked }),
    error: downloads.error,
  }
}

// The same where downloads are kept.
export const useVisibleDownloads = (): VisibleDownloads => useVisibleDownloadsOf(useDownloadsHost())

/**
 * How many of the downloads the viewer may see are queued or downloading, for the side menu's
 * badge: a locked library's count for nothing, so the badge never says they are there.
 */
export const useInProgressCount = (): number =>
  (useVisibleDownloads().visible ?? []).filter(isInProgress).length
