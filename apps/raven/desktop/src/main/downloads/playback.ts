import { relative, sep } from 'node:path'
import {
  DESKTOP_REPLIES,
  type DesktopReply,
  DOWNLOAD_KINDS,
  DOWNLOAD_STATUS_KINDS,
  isOpaqueId,
  type LocalFile,
} from '@raven/core'
import { DOWNLOAD_MESSAGES } from '@/main/downloads/downloadMessages'
import {
  entryById,
  entryByMedia,
  forgetServerPosition,
  notePending,
  noteWatched,
  oweOtherAccounts,
  sameGroup,
  savedPicturesOf,
  sortDownloads,
  type DownloadEntry,
} from '@/main/downloads/downloadState'
import type { DownloadsStore } from '@/main/downloads/downloadStore'
import { downloadsDirFor, sidecarPathFor, mediaPathFor } from '@/main/downloads/space'
import type { GrantedFile, Grants } from '@/main/grants'
import { errorText } from '@shared/desktop'
import type { LocalSidecar } from '@/main/player/loadTarget'
import { refused } from '@/main/replies'
import {
  type FileFacts,
  forgetResume,
  type PlayerState,
  readFacts as readFileFacts,
  resumeFor,
  watchedShare,
} from '@/main/playerState'
import type { ServerInUse } from '@/main/servers/activeServer'
import { loggable } from '@/main/servers/serverCalls'
import type { StateStore } from '@/main/stateStore'
import { MAX_QUEUE } from '@/shared/hostNames'

type OnNotedProps = { downloadId: string }

export type DownloadPlaybackDeps = {
  // Read here; every change goes through `change`, so the page hears it.
  store: DownloadsStore
  // The server in use: its downloads are matched to its titles; another's wait for it again.
  server: ServerInUse
  userData: string
  // A download plays through a grant: the page holds its id, never its path.
  grants: Grants
  // The player's state, which holds a download's resume spot and share watched.
  state: StateStore
  stat: (path: string) => Promise<{ size: number; mtimeMs: number }>
  now: () => number
  warn: (message: string) => void
  // Tells the page the list changed when only a share watched did.
  announce: () => void
  // A position was recorded as pending for this download, so the server is owed it.
  onNoted: (input: OnNotedProps) => void
  // The player left the download it was on, for another file or for nothing of this computer's.
  onLeft: () => void
  // The account signed in, as the page's session names it; null when none is.
  accountIdOf: () => string | null
  // The last account the page signed in with, kept past a sign out and a relaunch; null until one has.
  lastAccountIdOf: () => string | null
}

type OpenProps = { downloadId: string }

type OpenTitleProps = { mediaId: number }

type NextOfProps = { fileId: string }

type LabelOfProps = { path: string }

type LocalFileOfProps = { file: Readonly<GrantedFile> }

/**
 * What the player is told of a granted download besides its grant: its title, where it came
 * from, its media, its title art, and where the server had it when it was confirmed.
 */
type LocalFileFacts = Pick<LocalFile, 'label' | 'folder' | 'mediaId' | 'logo'> & {
  // 0 once a position was noted here, after which the local resume spot decides.
  serverPosition: number
}

type NoteOpenedProps = { fileId: string }

type NotePositionProps = { fileId: string; position: number; duration: number | null }

type NotePlayingProps = { fileId: string | null }

type PlaybackLeftProps = { fileId: string }

export type DownloadPlayback = {
  // Plays a ready download, with its group's later ready files queued.
  open: (input: OpenProps) => Promise<DesktopReply>
  /**
   * The granted video of a server title's ready download, which playing the title prefers: the
   * page is on it, and the next position noted for it is a play. Null when there is none, or its
   * file has gone.
   */
  openTitle: (input: OpenTitleProps) => Promise<string | null>
  /**
   * The file of a track's ready download, which the music engine in main plays in place of
   * the server's: a path, since no page holds it, and so no grant, which takes only videos.
   * Null when there is none, it is still downloading, or its file has gone.
   */
  trackPathOf: (input: OpenTitleProps) => Promise<string | null>
  /**
   * The next ready download of a granted download's group, granted, for a play whose queue has
   * run out (past `MAX_QUEUE`); null after the last, and for any other file.
   */
  nextOf: (input: NextOfProps) => Promise<Readonly<GrantedFile> | null>
  // The subtitle files kept beside a granted download's video; none for any other file.
  sidecarsOf: (fileId: string) => readonly LocalSidecar[]
  // The title of the download whose video is at `path`, else null.
  labelOf: (input: LabelOfProps) => string | null
  /**
   * A granted file's download, in one read of the list: null for any other file, and for a
   * download's file outside the downloads folder.
   */
  localFileOf: (input: LocalFileOfProps) => LocalFileFacts | null
  /**
   * The page opened a granted file: the page is on it, and the next position noted for a
   * download's video is a play.
   */
  noteOpened: (input: NoteOpenedProps) => void
  // A position saved for a granted file; for a download's video, what the server will hear.
  notePosition: (input: NotePositionProps) => void
  /**
   * What the engine loaded: a granted file, or nothing of this computer's (a server title, the
   * player hiding for a page with no video).
   */
  notePlaying: (input: NotePlayingProps) => void
  // The play page left this file; a page already on the next file stays on it.
  playbackLeft: (input: PlaybackLeftProps) => void
  // A page said ready: a new page, on no file, though the engine may not have stopped yet.
  noteNewPage: () => void
  /**
   * Whether the page or the engine is on this download's video, so a deletion waits until
   * both have left it.
   */
  isPlaying: (downloadId: string) => boolean
  /**
   * Whether the player would resume this download partway, short of where it counts as
   * watched: a title scrubbed back from its end is still being watched.
   */
  isMidTitle: (downloadId: string) => boolean
  /**
   * A download's share watched, as its row shows it: 1 once it is marked watched,
   * else the share its resume spot gives, null until its file was read. It takes the entry, so
   * the views read every row's share without searching the list for each.
   */
  watchedOf: (entry: DownloadEntry) => number | null
  // Reads these ready downloads' files for their share watched, then tells the page.
  readFiles: (entries: readonly DownloadEntry[]) => void
  // The queue's `onRemoved`: what names a removed download goes, its resume spot too.
  forget: (entries: readonly DownloadEntry[]) => void
}

// A sitting of a granted video: whether it is not played yet, and the account it belongs to.
type Sitting = { isFresh: boolean; accountId: string | null }

// What main knows of a granted video: the download it is, and its sitting once the page opened it.
type GrantedDownload = { downloadId: string; sitting: Sitting | null }

// A granted file one side of the player is on, and the download whose video it is, if any.
type Slot = { fileId: string | null; downloadId: string | null }

const NO_SLOT: Slot = { fileId: null, downloadId: null }

const PLAY_SIDES = { page: 'page', engine: 'engine' } as const

type ForgetVideosProps = { paths: readonly string[] }

// Drops these videos' resume spots; the same state when it holds none of them.
const forgetVideos = (state: PlayerState, { paths }: ForgetVideosProps): PlayerState =>
  paths.reduce((next, path) => forgetResume({ state: next, path }), state)

// Reaching the end drops the resume spot, so a download marked watched is read whole.
const isMarked = (entry: DownloadEntry | null): boolean =>
  entry !== null && entry.watchedAt !== null

// The title art the player's header draws for a download: a saga's film by its own name.
const logoOf = ({ pictures, group, label }: DownloadEntry): LocalFile['logo'] => {
  const { logo } = savedPicturesOf(pictures)
  if (logo === null) return null
  const name = group.kind === DOWNLOAD_KINDS.saga ? label : group.title
  return { pictureId: logo.id, name }
}

// The play side of Raven's downloads: a download played as a local file, and what it leaves.
export const createDownloadPlayback = (deps: DownloadPlaybackDeps): DownloadPlayback => {
  const { store, grants } = deps
  // Each ready download's video as last read, so the views read its share watched at once.
  const factsById = new Map<string, FileFacts>()
  /**
   * What main knows of each granted video, learnt as the files are opened: the download it is,
   * and its sitting once the page opened it. A fresh sitting is not played yet, so the first
   * position noted is its play; its account is the one signed in when the video was opened,
   * which every position of the sitting belongs to, so a sign in by another account partway
   * through never takes the rest of it.
   */
  const files = new Map<string, GrantedDownload>()
  /**
   * What the page opened and what the engine loaded, kept apart so neither clears the other:
   * the engine stopping while the page still plays a file, or the page leaving a file the
   * engine still has, leaves the download playing.
   */
  const playing: { page: Slot; engine: Slot } = { page: NO_SLOT, engine: NO_SLOT }

  type MediaPathOfProps = DownloadEntry

  const mediaPathOf = ({ serverId, mediaId, container }: MediaPathOfProps): string =>
    mediaPathFor({ userData: deps.userData, serverId, mediaId, container })

  const entryAt = (path: string): DownloadEntry | null =>
    store.read().entries.find((entry) => mediaPathOf(entry) === path) ?? null

  type LearnProps = { fileId: string; downloadId: string }

  // Notes whose a granted video is, keeping the sitting it may already have.
  const learn = ({ fileId, downloadId }: LearnProps): void => {
    files.set(fileId, { downloadId, sitting: files.get(fileId)?.sitting ?? null })
  }

  // The download behind a granted file; one granted outside `open` is found by its path.
  const entryOfFile = (fileId: string): DownloadEntry | null => {
    const known = files.get(fileId)
    if (known !== undefined) {
      const knownEntry = entryById({ state: store.read(), downloadId: known.downloadId })
      if (knownEntry !== null) return knownEntry
      /**
       * A grant can land after its download was removed, so a stale mapping gives way to the
       * path, where the same title downloaded again lives.
       */
      files.delete(fileId)
    }
    const file = grants.fileOf(fileId)
    const entry = file === null ? null : entryAt(file.path)
    if (entry !== null) learn({ fileId, downloadId: entry.downloadId })
    return entry
  }

  // Grants a download's video and remembers whose it is; null when the file has gone.
  const grantVideo = async (entry: DownloadEntry): Promise<string | null> => {
    const file = await grants.grant(mediaPathOf(entry))
    if (file === null) return null
    learn({ fileId: file.fileId, downloadId: entry.downloadId })
    return file.fileId
  }

  // The ready downloads after `entry` in its group, in play order.
  const laterReady = (entry: DownloadEntry): DownloadEntry[] => {
    const group = sortDownloads(store.read().entries).filter((other) =>
      sameGroup({ a: entry, b: other }),
    )
    const index = group.findIndex(({ downloadId }) => downloadId === entry.downloadId)
    return group
      .slice(index + 1)
      .filter((other) => other.status.kind === DOWNLOAD_STATUS_KINDS.ready)
  }

  // The first of `entries` whose video can still be granted.
  const firstGranted = async (
    entries: readonly DownloadEntry[],
  ): Promise<Readonly<GrantedFile> | null> => {
    const [first, ...rest] = entries
    if (first === undefined) return null
    const fileId = await grantVideo(first)
    const file = fileId === null ? null : grants.fileOf(fileId)
    return file ?? firstGranted(rest)
  }

  /**
   * The account a sitting belongs to: the one signed in, or while none is, the last that was,
   * so a play before the page sends its session waits for that account rather than going to
   * whoever signs in next. Null only before any account has signed in. A download from another
   * server than the one in use is tagged the same way: its play stays filed under its own server,
   * which sync sends only while it is in use, and goes only to this account.
   */
  const sittingAccountOf = (): string | null => deps.accountIdOf() ?? deps.lastAccountIdOf()

  type SitProps = { fileId: string; entry: DownloadEntry }

  const sit = ({ fileId, entry }: SitProps): void => {
    files.set(fileId, {
      downloadId: entry.downloadId,
      sitting: { isFresh: true, accountId: sittingAccountOf() },
    })
  }

  const open: DownloadPlayback['open'] = async ({ downloadId }) => {
    const entry = entryById({ state: store.read(), downloadId })
    if (entry === null || entry.status.kind !== DOWNLOAD_STATUS_KINDS.ready)
      return refused(DOWNLOAD_MESSAGES.unknown)
    const later = laterReady(entry).slice(0, MAX_QUEUE)
    const fileId = await grantVideo(entry)
    if (fileId === null) {
      deps.warn(`Raven could not open the file of ${loggable(entry.label)}`)
      return refused(DOWNLOAD_MESSAGES.fileGone)
    }
    sit({ fileId, entry })
    const queued = await Promise.all(
      later.map(async (other) => {
        const queuedId = await grantVideo(other)
        if (queuedId === null) {
          deps.warn(`Raven left ${loggable(other.label)} out of the queue: its file has gone`)
        }
        return queuedId
      }),
    )
    return {
      type: DESKTOP_REPLIES.play,
      target: {
        fileId,
        queue: queued.flatMap((queuedId) => (queuedId === null ? [] : [queuedId])),
      },
    }
  }

  const openTitle: DownloadPlayback['openTitle'] = async ({ mediaId }) => {
    const entry = entryByMedia({ state: store.read(), serverId: deps.server.current().id, mediaId })
    if (entry === null || entry.status.kind !== DOWNLOAD_STATUS_KINDS.ready) return null
    const fileId = await grantVideo(entry)
    if (fileId === null) {
      deps.warn(`Raven could not open the file of ${loggable(entry.label)}`)
      return null
    }
    noteOpened({ fileId })
    return fileId
  }

  const trackPathOf: DownloadPlayback['trackPathOf'] = async ({ mediaId }) => {
    const entry = entryByMedia({ state: store.read(), serverId: deps.server.current().id, mediaId })
    if (entry === null || entry.status.kind !== DOWNLOAD_STATUS_KINDS.ready) return null
    const facts = await readFileFacts({ stat: deps.stat, path: mediaPathOf(entry) })
    if (facts === null) deps.warn(`Raven could not open the file of ${loggable(entry.label)}`)
    return facts?.path ?? null
  }

  const nextOf: DownloadPlayback['nextOf'] = async ({ fileId }) => {
    const entry = entryOfFile(fileId)
    return entry === null ? null : firstGranted(laterReady(entry))
  }

  const sidecarsOf: DownloadPlayback['sidecarsOf'] = (fileId) => {
    const entry = entryOfFile(fileId)
    if (entry === null) return []
    const { serverId, mediaId } = entry
    return entry.sidecars.map(({ trackId, title, language }) => ({
      path: sidecarPathFor({ userData: deps.userData, serverId, mediaId, trackId }),
      title,
      language,
    }))
  }

  // "Downloaded from <server>" for a path in the downloads folder, or "Downloaded" once Raven no longer plays from its server; else null.
  const fromLabelOf = (path: string): string | null => {
    const [serverId = ''] = relative(downloadsDirFor({ userData: deps.userData }), path).split(sep)
    if (!isOpaqueId(serverId)) return null
    return deps.server.isInUse(serverId)
      ? DOWNLOAD_MESSAGES.downloadedFrom
      : DOWNLOAD_MESSAGES.downloadedElsewhere
  }

  // A saga's films each wear their own art, under the saga's name.
  const localFileOf: DownloadPlayback['localFileOf'] = ({ file }) => {
    const entry = entryAt(file.path)
    const folder = fromLabelOf(file.path)
    if (entry === null || folder === null) return null
    return {
      label: entry.label,
      folder,
      mediaId: entry.mediaId,
      logo: logoOf(entry),
      serverPosition: entry.serverPosition,
    }
  }

  const playingIds = (): (string | null)[] => [playing.page.downloadId, playing.engine.downloadId]

  type PlayProps = { side: keyof typeof playing; fileId: string | null }

  // Puts one side on a file, or on none, and says so once no side is on a download it was on.
  const play = ({ side, fileId }: PlayProps): void => {
    const before = playingIds()
    playing[side] = {
      fileId,
      downloadId: fileId === null ? null : (entryOfFile(fileId)?.downloadId ?? null),
    }
    const now = playingIds()
    if (before.some((downloadId) => downloadId !== null && !now.includes(downloadId))) {
      deps.onLeft()
    }
  }

  const noteOpened: DownloadPlayback['noteOpened'] = ({ fileId }) => {
    play({ side: PLAY_SIDES.page, fileId })
    const entry = entryOfFile(fileId)
    if (playing.page.downloadId !== null && entry !== null) sit({ fileId, entry })
  }

  const notePosition: DownloadPlayback['notePosition'] = ({ fileId, position, duration }) => {
    const file = grants.fileOf(fileId)
    const entry = entryOfFile(fileId)
    if (file === null || entry === null) return
    const { downloadId } = entry
    // The facts the player state saved this position under, so the next views read its share.
    factsById.set(downloadId, { path: file.path, size: file.size, mtimeMs: file.mtimeMs })
    const sitting = files.get(fileId)?.sitting ?? null
    const isPlay = sitting?.isFresh ?? false
    const at = deps.now()
    const { serverId } = entry
    const signedIn = deps.accountIdOf()
    const accountId = sitting === null ? sittingAccountOf() : sitting.accountId
    files.set(fileId, { downloadId, sitting: { isFresh: false, accountId } })
    store.update((state) => {
      const local = forgetServerPosition({ state, downloadId })
      // Signed out, the play is this Mac's alone: there is no account to send it under.
      const pending =
        accountId === null
          ? local
          : notePending({ state: local, downloadId, play: isPlay, position, at, accountId })
      // A sitting that outlived its account's sign in waits in `owed` until that account is back.
      const noted =
        accountId === signedIn
          ? pending
          : oweOtherAccounts({ state: pending, serverId, accountId: signedIn })
      return noteWatched({ state: noted, downloadId, position, duration, at })
    })
    deps.onNoted({ downloadId })
  }

  /**
   * The page may say it left one file after the next one opened, so only a leave of the file
   * the page is still on clears it.
   */
  const playbackLeft: DownloadPlayback['playbackLeft'] = ({ fileId }) => {
    if (playing.page.fileId === fileId) play({ side: PLAY_SIDES.page, fileId: null })
  }

  const isMidTitle: DownloadPlayback['isMidTitle'] = (downloadId) => {
    const entry = entryById({ state: store.read(), downloadId })
    if (entry === null) return false
    const state = deps.state.read()
    const path = mediaPathOf(entry)
    // The spot's own facts stand in until the file is read, so a launch need not wait for it.
    const file = factsById.get(downloadId) ?? state.resume.find((spot) => spot.path === path)
    if (file === undefined || resumeFor({ state, file }) === 0) return false
    return (watchedShare({ state, file }) ?? 0) < entry.watchedPercent / 100
  }

  const watchedOf: DownloadPlayback['watchedOf'] = (entry) => {
    if (isMarked(entry)) return 1
    const file = factsById.get(entry.downloadId)
    return file === undefined ? null : watchedShare({ state: deps.state.read(), file })
  }

  // Reads a ready download's file for its share watched; a file that cannot be read shows none.
  const readFacts = async (entry: DownloadEntry): Promise<boolean> => {
    const path = mediaPathOf(entry)
    const facts = await readFileFacts({ stat: deps.stat, path })
    // A download removed while its file was read keeps nothing.
    if (
      facts === null ||
      entryById({ state: store.read(), downloadId: entry.downloadId }) === null
    ) {
      return false
    }
    factsById.set(entry.downloadId, facts)
    return true
  }

  const readAll = async (entries: readonly DownloadEntry[]): Promise<void> => {
    const read = await Promise.all(entries.map(readFacts))
    if (read.includes(true)) deps.announce()
  }

  const readFiles: DownloadPlayback['readFiles'] = (entries) => {
    readAll(entries).catch((error: unknown) => {
      deps.warn(`Raven could not read its downloaded files: ${loggable(errorText(error))}`)
    })
  }

  const forget: DownloadPlayback['forget'] = (entries) => {
    const removed = new Set(entries.map(({ downloadId }) => downloadId))
    deps.state.update((state) => forgetVideos(state, { paths: entries.map(mediaPathOf) }))
    removed.forEach((downloadId) => factsById.delete(downloadId))
    ;[...files]
      .filter(([, { downloadId }]) => removed.has(downloadId))
      .forEach(([fileId]) => files.delete(fileId))
  }

  return {
    open,
    openTitle,
    trackPathOf,
    nextOf,
    sidecarsOf,
    labelOf: ({ path }) => entryAt(path)?.label ?? null,
    localFileOf,
    noteOpened,
    notePosition,
    notePlaying: ({ fileId }) => play({ side: PLAY_SIDES.engine, fileId }),
    playbackLeft,
    noteNewPage: () => play({ side: PLAY_SIDES.page, fileId: null }),
    isPlaying: (downloadId) => playingIds().includes(downloadId),
    isMidTitle,
    watchedOf,
    readFiles,
    forget,
  }
}
