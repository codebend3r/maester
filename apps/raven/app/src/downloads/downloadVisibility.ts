import { downloadKeyOf } from '@raven/native/headless'
import type { Track } from '@raven/core'
import type { TrackPlan } from '@raven/native/headless'

import {
  DOWNLOAD_KINDS,
  type DownloadEntry,
  type VideoEntry,
  isDone,
  isLockedEntry,
  libraryOfEntry,
} from '@/downloads/downloadEntries'

// Every download by its key, as the store holds them.
export type Entries = Readonly<Record<string, DownloadEntry>>

type IsVisibleProps = {
  entry: DownloadEntry
  // Whether this device holds the unlock of the server the download is from.
  isUnlocked: boolean
}

/**
 * Whether a viewer may see a download now: one from a library the server locks only while the PIN
 * unlock is held. What is hidden stays on the device, and still comes in.
 */
export const isVisible = ({ entry, isUnlocked }: IsVisibleProps): boolean =>
  isUnlocked || !isLockedEntry(entry)

type LibraryEntriesOfProps = {
  entries: Entries
  serverId: string
  libraryId: number
  isUnlocked: boolean
}

// The downloads a viewer may see now of one library on one server, wherever each stands.
export const libraryEntriesOf = ({
  entries,
  serverId,
  libraryId,
  isUnlocked,
}: LibraryEntriesOfProps): DownloadEntry[] =>
  Object.values(entries).filter(
    (entry) =>
      entry.serverId === serverId &&
      (libraryOfEntry(entry)?.id ?? null) === libraryId &&
      isVisible({ entry, isUnlocked }),
  )

type DownloadedOfProps = {
  entries: Entries
  serverId: string
  mediaId: number
  isUnlocked: boolean
}

// The finished download of `mediaId` from `serverId` a viewer may see now, or null.
const downloadedOf = ({
  entries,
  serverId,
  mediaId,
  isUnlocked,
}: DownloadedOfProps): DownloadEntry | null => {
  const entry = entries[downloadKeyOf({ serverId, id: mediaId })]
  if (entry === undefined || !isDone(entry)) return null
  return isVisible({ entry, isUnlocked }) ? entry : null
}

// The finished download of video `mediaId` from `serverId`, or null, as for one hidden by its lock.
export const downloadedVideoOf = (props: DownloadedOfProps): VideoEntry | null => {
  const entry = downloadedOf(props)
  if (entry === null || entry.kind !== DOWNLOAD_KINDS.video) return null
  return entry
}

// What the music host reads as each track plays, so a download finished meanwhile is found.
type TrackPlanReading = {
  entries: Entries
  // Whether this device holds the server's PIN unlock now.
  isUnlocked: boolean
  // The `file://` address a download's path is at now.
  uriOf: (path: string) => string
}

type TrackPlanForProps = {
  serverId: string
  read: () => TrackPlanReading
  // Told what each track really plays from as its source is made, for Now Playing to say.
  onStream: TrackPlan['onStream']
}

// What a track plays from before the server's file: its download, with the cover saved beside it.
export const trackPlanFor = ({ serverId, read, onStream }: TrackPlanForProps): TrackPlan => ({
  downloadedOf: (track: Track) => {
    const { entries, isUnlocked, uriOf } = read()
    const entry = downloadedOf({ entries, serverId, mediaId: track.id, isUnlocked })
    if (entry === null || entry.kind !== DOWNLOAD_KINDS.track) return null
    return {
      uri: uriOf(entry.path),
      artworkUri: entry.artPath === null ? null : uriOf(entry.artPath),
      kbps: entry.kbps,
    }
  },
  streamKbps: async () => null,
  onStream,
})
