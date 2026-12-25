import type { Track } from '@raven/core'
import { IGNORED, downloadKeyOf } from '@raven/native/headless'
import { useToast } from '@raven/wren-native'

import { type DownloadCollection, refusalOf } from '@/downloads/downloadEntries'
import { arrivingOf, useDownloadProgress } from '@/downloads/downloadProgress'
import { useDownloads } from '@/downloads/downloadStore'
import { downloadProgressOf } from '@/downloads/downloadViews'

type UseCollectionDownloadProps = {
  serverId: string
  tracks: readonly Track[]
  collection: DownloadCollection
}

/**
 * An album's or a playlist's download, wherever it is offered: how far it has come, `share` of it
 * from 0 to 1 moving between songs, and what starts it, or a failed one again, and removes it. A
 * download the storage limit refuses says why in a toast.
 */
export const useCollectionDownload = ({
  serverId,
  tracks,
  collection,
}: UseCollectionDownloadProps) => {
  const entries = useDownloads((state) => state.entries)
  const playlists = useDownloads((state) => state.playlists)
  const downloadTracks = useDownloads((state) => state.downloadTracks)
  const removeCollection = useDownloads((state) => state.remove)
  const mediaIds = tracks.map(({ id }) => id)
  const progress = downloadProgressOf({ entries, playlists, serverId, mediaIds, collection })
  const keys = mediaIds.map((id) => downloadKeyOf({ serverId, id }))
  const arriving = useDownloadProgress(({ readings }) => arrivingOf({ entries, readings, keys }))
  const download = () => {
    downloadTracks({ serverId, tracks, collection }).then((outcome) => {
      const refusal = refusalOf(outcome)
      if (refusal !== null) useToast.getState().show(refusal)
    }, IGNORED)
  }
  const remove = () => {
    removeCollection({ serverId, collection }).catch(IGNORED)
  }
  return {
    progress,
    share: (progress.done + arriving) / Math.max(1, progress.total),
    download,
    remove,
  }
}
