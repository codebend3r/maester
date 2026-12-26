import type { Track } from '@raven/core'
import { RAVEN_SERVER, downloadKeyOf } from '@raven/native/headless'
import { OK_COMPUTER } from '@raven/wren-native/testing'

import {
  DOWNLOAD_STATUSES,
  type DownloadEntry,
  type DownloadsValues,
} from '@/downloads/downloadEntries'

// What each finished track of `downloadsFor` takes on the device.
export const DOWNLOADED_BYTES = 4_200_000

type TrackDownload = { track: Track; status: DownloadEntry['status'] }

// Tracks of OK Computer downloaded from its page on Raven's own server, each at the status named.
export const downloadsFor = (tracks: readonly TrackDownload[]): DownloadsValues['entries'] =>
  Object.fromEntries(
    tracks.map(({ track, status }) => [
      downloadKeyOf({ serverId: RAVEN_SERVER.id, id: track.id }),
      {
        mediaId: track.id,
        serverId: RAVEN_SERVER.id,
        kbps: null,
        bytes: status === DOWNLOAD_STATUSES.done ? DOWNLOADED_BYTES : 0,
        path: `downloads/${RAVEN_SERVER.id}/${track.id}/media.flac`,
        coverPath: null,
        track,
        album: OK_COMPUTER,
        status,
        queueStamp: 1,
      },
    ]),
  )
