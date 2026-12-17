import {
  type ApiClient,
  type Library,
  SCAN_KINDS,
  isRefreshingRatings,
  isScanning,
} from '@raven/core'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { afterRematch, afterRescan } from '@/query/invalidate'
import { KEY_PREFIXES } from '@/query/keys'

type UseLibraryCallProps = {
  library: Library
  call: (id: number) => Promise<Library>
}

/**
 * One call to the server about a library, whose answer is the library as it stands after: it
 * goes into the cache at once, and the listings that hold a scan's progress are read again.
 */
const useLibraryCall = ({ library, call }: UseLibraryCallProps) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => call(library.id),
    onSuccess: (updated) => {
      queryClient.setQueryData(KEY_PREFIXES.library(library.id), updated)
      return afterRescan(queryClient)
    },
  })
}

const ignore = () => undefined

type UseServerLibraryActionsProps = {
  api: ApiClient
  library: Library
  // Called once the server has queued the library's intros and credits scan.
  onMarkersQueued?: () => void
  // Called with how many albums a merge joined.
  onAlbumsMerged?: (merged: number) => void
  // Called with how many albums a rematch of covers will look at, once the server has queued it.
  onCoversRematching?: (albums: number) => void
}

/**
 * A library's owner actions on one server: Quick scan, Full scan, Scan intros and credits,
 * Update ratings, Match again, Merge duplicate albums and Rematch covers, the long ones each
 * with the Cancel that stops it. A press shows at once; the library's own status keeps the running flags up
 * until the work has ended, as an answer can already be idle for a library with nothing to do.
 */
export const useServerLibraryActions = ({
  api,
  library,
  onMarkersQueued = ignore,
  onAlbumsMerged = ignore,
  onCoversRematching = ignore,
}: UseServerLibraryActionsProps) => {
  const queryClient = useQueryClient()
  const quickScan = useLibraryCall({ library, call: (id) => api.quickScanLibrary(id) })
  const cancelQuickScan = useLibraryCall({ library, call: (id) => api.cancelQuickScan(id) })
  const fullScan = useLibraryCall({ library, call: (id) => api.scanLibrary(id) })
  const cancelFullScan = useLibraryCall({ library, call: (id) => api.cancelScan(id) })
  const scanMarkers = useLibraryCall({
    library,
    call: async (id) => {
      const updated = await api.scanLibraryMarkers(id)
      onMarkersQueued()
      return updated
    },
  })
  const updateRatings = useLibraryCall({ library, call: (id) => api.updateLibraryRatings(id) })
  const cancelRatings = useLibraryCall({ library, call: (id) => api.cancelLibraryRatings(id) })
  const rematch = useMutation({
    mutationFn: () => api.matchLibrary(library.id),
    onSuccess: (updated) => {
      queryClient.setQueryData(KEY_PREFIXES.library(library.id), updated)
      return afterRematch({ queryClient, libraryId: library.id })
    },
  })
  const mergeAlbums = useMutation({
    mutationFn: () => api.mergeLibraryAlbums(library.id),
    onSuccess: ({ merged }) => {
      onAlbumsMerged(merged)
      return afterRematch({ queryClient, libraryId: library.id })
    },
  })
  // The server works through the albums in the background and tells the account as it goes.
  const rematchCovers = useMutation({
    mutationFn: () => api.rematchAlbumCovers(library.id),
    onSuccess: ({ albums }) => onCoversRematching(albums),
  })
  const { scan } = library
  const isScanRunning = isScanning(scan)
  const isQuickScanning = quickScan.isPending || (isScanRunning && scan.kind === SCAN_KINDS.quick)
  const isFullScanning = fullScan.isPending || (isScanRunning && scan.kind === SCAN_KINDS.full)
  const isUpdatingRatings = updateRatings.isPending || isRefreshingRatings(library)
  return {
    quickScan,
    cancelQuickScan,
    fullScan,
    cancelFullScan,
    scanMarkers,
    updateRatings,
    cancelRatings,
    rematch,
    mergeAlbums,
    rematchCovers,
    isQuickScanning,
    isFullScanning,
    isUpdatingRatings,
    /**
     * Whether any of the library's long work is starting or running: a scan of either kind, its
     * intros and credits being queued, or its ratings. While it is, no other may start, so a
     * second press never scans twice; the running one's own button stays, as its Cancel.
     */
    isBusy: isQuickScanning || isFullScanning || isUpdatingRatings || scanMarkers.isPending,
  }
}
