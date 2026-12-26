import type { Library } from '@raven/core'
import { useEffect } from 'react'

import { libraryEntriesOf } from '@/downloads/downloadVisibility'
import { useShowsLocked } from '@/downloads/useShowsLocked'
import { canDownload } from '@/layouts'
import type { AppQueries } from '@/queries/useAppQueries'
import { useDownloads } from '@/stores/downloads'

type UseLibraryDownloadCountProps = { session: AppQueries; library: Library }

/**
 * How many downloads of this library a viewer may see now, wherever each stands, which lists its
 * Downloads page while there are any; always none on a TV. The library's lock is written onto its
 * downloads first, so one the server has opened since they were asked for shows them.
 */
export const useLibraryDownloadCount = ({
  session,
  library,
}: UseLibraryDownloadCountProps): number => {
  const serverId = session.server.id
  const libraryId = library.id
  const isLocked = library.settings.locked
  const isUnlocked = useShowsLocked({ session })
  useEffect(() => {
    if (!canDownload) return
    useDownloads.getState().refreshLocks({ serverId, locks: [{ libraryId, isLocked }] })
  }, [serverId, libraryId, isLocked])
  return useDownloads(({ entries }) =>
    canDownload ? libraryEntriesOf({ entries, serverId, libraryId, isUnlocked }).length : 0,
  )
}
