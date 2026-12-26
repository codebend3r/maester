import { useActiveServer } from '@raven/ui/headless'
import {
  useVisibleDownloadsOf,
  type VisibleDownloads,
} from '@/downloads/DownloadsPage/useVisibleDownloads'
import { downloadsOfLibrary } from '@/downloads/LibraryDownloads/downloadedTitles'
import { useDownloadsHostOrNone } from '@/stores/downloadsHost'

type LibraryDownloadsRead = {
  // What of the library is downloaded here; null until read, and none where nothing keeps downloads.
  views: VisibleDownloads['visible']
  error: Error | null
}

// The downloads that came from library `libraryId` of the server in use.
export const useLibraryDownloads = (libraryId: number): LibraryDownloadsRead => {
  const host = useDownloadsHostOrNone()
  const serverId = useActiveServer((state) => state.active?.serverId ?? null)
  const { visible, error } = useVisibleDownloadsOf(host)
  if (host === null) return { views: [], error: null }
  return {
    views: visible && downloadsOfLibrary({ downloads: visible, libraryId, serverId }),
    error,
  }
}
