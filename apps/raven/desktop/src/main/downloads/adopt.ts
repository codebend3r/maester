import { DOWNLOAD_STATUS_KINDS } from '@raven/core'
import {
  type DownloadEntry,
  type DownloadsState,
  hasPending,
  NO_PENDING,
  type Owed,
  owe,
  oweIn,
} from '@/main/downloads/downloadState'
import { entryDirFor, serverDirFor } from '@/main/downloads/space'
import { errorText } from '@shared/desktop'
import { loggable } from '@/main/servers/serverCalls'

type IsSameListProps<T> = { left: readonly T[]; right: readonly T[] }

const isSameList = <T>({ left, right }: IsSameListProps<T>): boolean =>
  left.length === right.length && left.every((item, index) => item === right[index])

type AdoptServersProps = {
  state: DownloadsState
  serverId: string
  adopted: readonly string[]
  dropped: readonly string[]
  moved: ReadonlySet<string>
}

/**
 * Files an older Raven's downloads at the first launch after its upgrade. The downloads in
 * `moved`, an adopted server's whose folders now sit under the home server's id, become the home
 * server's, and what an adopted server was owed, or its downloads that did not move still owe, is
 * the home server's too. A `dropped` server's (one an older Raven kept that no account can name,
 * its id being Raven's own) is no longer reached: a ready one stays to play, owing nothing, and the
 * rest go, as does what it was owed. Every other server's downloads are the account's servers' and
 * stay as they are. Nothing to change, as at every launch after the first, hands back the same state.
 */
export const adoptServers = ({
  state,
  serverId,
  adopted,
  dropped,
  moved,
}: AdoptServersProps): DownloadsState => {
  const isUnreached = (entry: DownloadEntry): boolean =>
    dropped.includes(entry.serverId) || adopted.includes(entry.serverId)
  const entries = state.entries.flatMap((entry): DownloadEntry[] => {
    if (moved.has(entry.downloadId)) return [{ ...entry, serverId }]
    if (!isUnreached(entry)) return [entry]
    if (entry.status.kind !== DOWNLOAD_STATUS_KINDS.ready) return []
    return [hasPending(entry) ? { ...entry, pending: NO_PENDING } : entry]
  })
  /**
   * An adopted server's download that stayed where it was (a twin of a title the server has, or a
   * folder that could not move) still owes what was watched of it, now to the server.
   */
  const unmoved = state.entries
    .filter((entry) => adopted.includes(entry.serverId) && !moved.has(entry.downloadId))
    .map((entry) => ({ ...entry, serverId }))
  const carried = state.owed
    .filter((item) => !dropped.includes(item.serverId))
    .reduce<Owed[]>(
      (kept, item) =>
        oweIn({
          owed: kept,
          item: adopted.includes(item.serverId) ? { ...item, serverId } : item,
        }),
      [],
    )
  const owed = owe({ state: { ...state, owed: carried }, entries: unmoved })
  return isSameList({ left: entries, right: state.entries }) &&
    isSameList({ left: owed, right: state.owed })
    ? state
    : { ...state, entries, owed }
}

type RenameProps = { from: string; to: string }

// The parts of `node:fs/promises` the move uses; main passes a recursive `mkdir`.
export type AdoptFs = {
  mkdir: (path: string) => Promise<void>
  rename: (input: RenameProps) => Promise<void>
  exists: (path: string) => Promise<boolean>
}

type MovableOfProps = {
  state: DownloadsState
  serverId: string
  adopted: readonly string[]
}

// An adopted server's downloads whose folders move: one per title, none the server already has.
const movableOf = ({ state, serverId, adopted }: MovableOfProps): DownloadEntry[] => {
  const held = new Set(
    state.entries.filter((entry) => entry.serverId === serverId).map(({ mediaId }) => mediaId),
  )
  const movable = state.entries.filter(
    (entry) => adopted.includes(entry.serverId) && !held.has(entry.mediaId),
  )
  return movable.filter(
    (entry, index) => movable.findIndex(({ mediaId }) => mediaId === entry.mediaId) === index,
  )
}

type SettleDownloadsProps = {
  state: DownloadsState
  serverId: string
  adopted: readonly string[]
  // The servers an older Raven kept that were not the home one, which no account can name.
  dropped: readonly string[]
  userData: string
  fs: AdoptFs
  warn: (message: string) => void
}

/**
 * At launch, before the downloads start: an older Raven's downloads filed (`adoptServers`). An adopted
 * server's folders move under the server's id first, one at a time; a folder that is already
 * there (a launch that ended before it saved) or was never made counts as moved, and one that
 * cannot move stays where it is, playable, what it owed owed by the server. Never rejects.
 */
export const settleDownloads = async ({
  state,
  serverId,
  adopted,
  dropped,
  userData,
  fs,
  warn,
}: SettleDownloadsProps): Promise<DownloadsState> => {
  const movable = movableOf({ state, serverId, adopted })
  if (movable.length > 0) {
    await fs.mkdir(serverDirFor({ userData, serverId })).catch(() => undefined)
  }
  const isThere = (path: string): Promise<boolean> => fs.exists(path).catch(() => false)
  const moveOne = async (entry: DownloadEntry): Promise<boolean> => {
    const from = entryDirFor({ userData, ...entry })
    const to = entryDirFor({ userData, serverId, mediaId: entry.mediaId })
    try {
      await fs.rename({ from, to })
      return true
    } catch (error) {
      // A queued download may have no folder yet: there is nothing to move.
      if ((await isThere(to)) || !(await isThere(from))) return true
      warn(`Raven could not move a download to its server: ${loggable(errorText(error))}`)
      return false
    }
  }
  const moved = await movable.reduce<Promise<ReadonlySet<string>>>(async (soFar, entry) => {
    const done = await soFar
    return (await moveOne(entry)) ? new Set([...done, entry.downloadId]) : done
  }, Promise.resolve(new Set()))
  return adoptServers({ state, serverId, adopted, dropped, moved })
}
