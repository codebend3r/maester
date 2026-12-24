import { MOST_DOWNLOAD_PERMITS } from '@raven/core'

import { type DownloadEntry, type EntryUpdate, isUnderway } from '@/downloads/downloadEntries'
import type { DownloadDevice, DownloadServer } from '@/downloads/runContext'

// How long a download waits for its permit, so a server that never answers does not hold the queue.
const PERMITS_WAIT_MS = 10_000

type AskForPermitsProps = {
  entries: readonly DownloadEntry[]
  device: DownloadDevice
  // Writes a permit onto its entry, unless it was let go of or queued again meanwhile.
  update: (props: EntryUpdate) => void
}

type AskForProps = { server: DownloadServer; asked: readonly DownloadEntry[] }

type ChunksOfProps = { entries: readonly DownloadEntry[]; size: number }

const chunksOf = ({ entries, size }: ChunksOfProps): (readonly DownloadEntry[])[] =>
  Array.from({ length: Math.ceil(entries.length / size) }, (_, at) =>
    entries.slice(at * size, (at + 1) * size),
  )

/**
 * Asks each server for the permits its waiting downloads lack, so each one finishes though its
 * library locks before its turn comes. The server gives one only while the account can see the
 * media, so this runs as a download is asked for. Never rejects: a server that gives none, one
 * from before permits among them, leaves a download to finish only while its library is open.
 */
const askForPermits = async ({ entries, device, update }: AskForPermitsProps): Promise<void> => {
  const now = device.now()
  const lacking = entries.filter(
    (entry) => isUnderway(entry) && (entry.permit?.expiresAt ?? 0) <= now,
  )
  const askFor = async ({ server, asked }: AskForProps): Promise<void> => {
    const permits = await server.permits(asked.map(({ mediaId }) => mediaId))
    const byMedia = new Map(permits.map(({ mediaId, ...permit }) => [mediaId, permit]))
    asked.forEach((entry) => {
      const permit = byMedia.get(entry.mediaId)
      if (permit !== undefined) update({ entry, change: { permit } })
    })
  }
  const serverIds = [...new Set(lacking.map(({ serverId }) => serverId))]
  await Promise.allSettled(
    serverIds.flatMap((serverId) => {
      const server = device.serverOf({ serverId, permit: null })
      if (server === null) return []
      const from = lacking.filter((entry) => entry.serverId === serverId)
      return chunksOf({ entries: from, size: MOST_DOWNLOAD_PERMITS }).map((asked) =>
        askFor({ server, asked }),
      )
    }),
  )
}

type PermitKeeperProps = Pick<AskForPermitsProps, 'update'> & {
  // The device and the downloads as they stand once an ask begins.
  deviceOf: () => DownloadDevice
  entriesNow: () => readonly DownloadEntry[]
}

/**
 * What the queue waits on before it starts: the permits the waiting downloads lack, or
 * `PERMITS_WAIT_MS`. A show asks for all its seasons at once, and the server counts these asks
 * strictly, so those of one turn share the one ask still to begin.
 */
export const createPermitKeeper = ({ deviceOf, entriesNow, update }: PermitKeeperProps) => {
  let asking: Promise<void> | null = null
  return (): Promise<void> => {
    asking ??= Promise.resolve().then(() => {
      asking = null
      const device = deviceOf()
      return Promise.race([
        askForPermits({ entries: entriesNow(), device, update }),
        device.wait(PERMITS_WAIT_MS),
      ])
    })
    return asking
  }
}
