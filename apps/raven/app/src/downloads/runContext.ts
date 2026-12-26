import type { AudioPlatform, DeviceDownload, DownloadPermit, MediaTracks } from '@raven/core'
import {
  type AppActivity,
  type DiskSource,
  type DownloadAsk,
  type DownloadDisk,
  type SourceOutcome,
  keyOfEntry,
} from '@raven/native/headless'

import type { DownloadEntry, DownloadGroup, EntryChange } from '@/downloads/downloadEntries'
import type { DownloadProgressActions } from '@/stores/downloadProgress'

// What a download asks of the server it is from.
export type DownloadServer = {
  // Where a download's bytes come from, by a ticket asked for anew each time.
  source: (ask: DownloadAsk) => Promise<SourceOutcome>
  // Leave for each media the account may see now to finish downloading once its library locks.
  permits: (mediaIds: number[]) => Promise<DownloadPermit[]>
  // Starts or reads the server's MP4 copy of a video.
  prepare: (mediaId: number) => Promise<DeviceDownload>
  tracks: (mediaId: number) => Promise<MediaTracks>
  // The headers a picture's request carries on this server.
  pictureHeaders: (uri: string) => Promise<Record<string, string>>
  // A movie's or show's title art, read from the server; null for anything else, or none.
  titleArtOf: (group: DownloadGroup) => Promise<string | null>
}

// The server to ask, and the permit its calls carry; null for none.
export type ServerOfProps = { serverId: string; permit: string | null }

export type DownloadDevice = {
  disk: DownloadDisk
  // Whose player plays the tracks here, which says what it can decode.
  audioPlatform: AudioPlatform
  // The server a download is from, or null when this device no longer holds it.
  serverOf: (props: ServerOfProps) => DownloadServer | null
  now: () => number
  wait: (ms: number) => Promise<void>
  /**
   * Whether the app is in front, where the system goes on downloading for one it has suspended
   * (iOS); null where downloads stop with the app, and nothing is gained by handing one over.
   */
  activity: AppActivity | null
}

// What one download's run reads and writes while it fetches.
type RunContext = {
  device: DownloadDevice
  server: DownloadServer
  // The entry as it stands now, or null once it was let go of or queued again.
  current: () => DownloadEntry | null
  // Writes `change` onto the entry, unless it was let go of or queued again meanwhile.
  update: (change: EntryChange) => void
  progress: DownloadProgressActions
  // Aborted when the download is cancelled.
  signal: AbortSignal
}

export type RunProps = { entry: DownloadEntry; context: RunContext }

type ServerForProps = { device: Pick<DownloadDevice, 'serverOf'>; entry: DownloadEntry }

// The server a download is from, its calls carrying the download's permit; null when this device no longer holds it.
export const serverFor = ({ device, entry }: ServerForProps): DownloadServer | null =>
  device.serverOf({ serverId: entry.serverId, permit: entry.permit?.token ?? null })

type FetchBytesProps = RunProps & {
  ask: DownloadAsk
  // The source already asked for; a fetch that starts over asks for another.
  source: DiskSource
  signal: AbortSignal
  // Hears that bytes are coming, each time more have.
  onBytes: () => void
}

// Fetches a download's bytes onto the disk, reading them as they come; resolves how many.
export const fetchBytes = async ({
  entry,
  context: { server, device, progress },
  ask,
  source,
  signal,
  onBytes,
}: FetchBytesProps): Promise<number> => {
  const key = keyOfEntry(entry)
  try {
    return await device.disk.fetch({
      source,
      renew: async () => {
        const outcome = await server.source(ask)
        if (!outcome.ok) throw new Error(outcome.message)
        return outcome.source
      },
      path: entry.path,
      signal,
      onProgress: ({ bytes: written, total }) => {
        onBytes()
        progress.read({ key, bytes: written, total, now: device.now() })
      },
    })
  } finally {
    progress.forget({ key })
  }
}
