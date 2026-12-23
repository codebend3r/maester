import {
  type AudioDevice,
  DESKTOP_REPLIES,
  DESKTOP_REQUESTS,
  type DesktopReply,
  type DesktopRequest,
  isDesktopRequest,
  type OutputSettings,
  type PlayRepeat,
  type WindowAction,
} from '@raven/core'
import type { PageAccount } from '@/main/accounts/pageAccount'
import { pickOutput } from '@/main/desktopConfig'
import type { DownloadService } from '@/main/downloads/downloadService'
import type { GrantedFile, Grants } from '@/main/grants'
import { resumeFor, savePosition, setTrackPick, trackPickFor } from '@/main/playerState'
import { DONE, refused } from '@/main/replies'
import type { ActiveServer } from '@/main/servers/activeServer'
import type { LinkOpener } from '@/main/servers/linkOpener'
import { DIRECTORY_MESSAGES, type ServerDirectory } from '@/main/servers/serverDirectory'
import type { ServerTitles } from '@/main/servers/serverTitles'
import type { StateStore } from '@/main/stateStore'
import { UPDATE_COPY, type UpdateService } from '@/main/updateService'
import { PLAYER_MESSAGES } from '@/main/player/playerMessages'
import type { WindowResizeMove, WindowResizeStart } from '@/main/windowChrome'

export const MESSAGES = {
  missing: 'That file could not be found.',
  notOpen: PLAYER_MESSAGES.notOpen,
  unknownRequest: 'Raven does not understand that request.',
  failed: 'Raven could not do that. Try again.',
  badSession: 'Raven could not read that sign in.',
} as const

export type DesktopServiceDeps = {
  grants: Grants
  store: StateStore
  onReady: () => void
  onError: (error: unknown) => void
  now: () => number
  output: {
    read: () => Promise<{ output: OutputSettings; devices: AudioDevice[]; isEngineReady: boolean }>
    write: (output: OutputSettings) => Promise<void>
  }
  setWindowButtons: (isVisible: boolean) => void
  // Ticks the playing video's repeat in the menu; null while no video is up.
  showRepeat: (repeat: PlayRepeat | null) => void
  controlWindow: (action: WindowAction) => void
  startWindowResize: (start: WindowResizeStart) => void
  moveWindowResize: (move: WindowResizeMove) => void
  links: LinkOpener
  updates: UpdateService
  downloads: DownloadService
  // The page's sign in, which main uses for every call to the server.
  account: Pick<PageAccount, 'set'>
  titles: ServerTitles
  // The server in use, and main's reads of the account's others.
  servers: Pick<ActiveServer, 'use'> & Pick<ServerDirectory, 'check' | 'librariesOf'>
}

// Each request by its type, so a handler takes the very request it answers.
type RequestOf = { [R in DesktopRequest as R['type']]: R }

type RequestType = keyof RequestOf

type Handler<K extends RequestType> = (
  request: RequestOf[K],
) => DesktopReply | Promise<DesktopReply>

// A handler for every request type in `K`.
type Handlers<K extends RequestType> = { [P in K]: Handler<P> }

// Some request types' handlers, one domain's: the domains together answer every type.
type DomainHandlers = Partial<Handlers<RequestType>>

type RunProps<K extends RequestType> = { type: K; request: RequestOf[K] }

export type DesktopService = {
  handle: (request: unknown) => Promise<DesktopReply>
  // A batch of links main was handed (`open-url`); the opener acts on the first.
  openLinks: (links: readonly string[]) => Promise<DesktopReply>
}

export const createDesktopService = (deps: DesktopServiceDeps): DesktopService => {
  const { grants, store, now } = deps
  const { playback } = deps.downloads

  type Labelled = { fileId: string; label: string }

  // A granted file under its download's title; null for none, and for one whose download has gone.
  const labelled = (file: Readonly<GrantedFile> | null): Labelled | null => {
    if (file === null) return null
    const label = playback.labelOf({ path: file.path })
    return label === null ? null : { fileId: file.fileId, label }
  }

  const failed = (error: unknown): DesktopReply => {
    deps.onError(error)
    return refused(MESSAGES.failed)
  }

  type NextAfterProps = {
    file: GrantedFile
    queue: readonly string[]
  }

  // What plays after `file`: the first of its queue still downloaded, else the next of its group.
  const nextAfter = async ({
    file,
    queue,
  }: NextAfterProps): Promise<{ fileId: string; label: string; queue: string[] } | null> => {
    const files = queue.map((fileId) => labelled(grants.fileOf(fileId)))
    const index = files.findIndex((queued) => queued !== null)
    const queued = files[index] ?? null
    if (queued !== null) return { ...queued, queue: queue.slice(index + 1) }
    const following = labelled(await playback.nextOf({ fileId: file.fileId }))
    return following === null ? null : { ...following, queue: [] }
  }

  const describeFile: Handler<typeof DESKTOP_REQUESTS.describeFile> = async (request) => {
    const file = grants.fileOf(request.fileId)
    if (file === null) return refused(MESSAGES.notOpen)
    const local = playback.localFileOf({ file })
    // A grant outlives its download, so a play queue can reach a deleted one: it is missing.
    if (local === null) return refused(MESSAGES.missing)
    // The page describes a file each time it opens one, so this is where a play begins.
    playback.noteOpened({ fileId: file.fileId })
    const { serverPosition, ...shown } = local
    return {
      type: DESKTOP_REPLIES.file,
      file: {
        fileId: file.fileId,
        ...shown,
        resumeAt: resumeFor({ state: store.read(), file, fallback: serverPosition }),
        next: await nextAfter({ file, queue: request.queue }),
        tracks: trackPickFor({ state: store.read(), path: file.path }),
      },
    }
  }

  const recordPosition: Handler<typeof DESKTOP_REQUESTS.savePosition> = (request) => {
    const file = grants.fileOf(request.fileId)
    if (file === null) return refused(MESSAGES.notOpen)
    store.update((state) =>
      savePosition({
        state,
        file: { path: file.path, size: file.size, mtimeMs: file.mtimeMs },
        position: request.position,
        duration: request.duration,
        at: now(),
      }),
    )
    playback.notePosition({
      fileId: file.fileId,
      position: request.position,
      duration: request.duration,
    })
    return DONE
  }

  const saveTracks: Handler<typeof DESKTOP_REQUESTS.saveTracks> = (request) => {
    const file = grants.fileOf(request.fileId)
    if (file === null) return refused(MESSAGES.notOpen)
    store.update((state) =>
      setTrackPick({
        state,
        path: file.path,
        audio: request.audio,
        subtitle: request.subtitle,
        at: now(),
      }),
    )
    return DONE
  }

  // The page and a download playing.
  const pageHandlers = {
    [DESKTOP_REQUESTS.ready]: () => {
      deps.downloads.pageReady()
      deps.onReady()
      return DONE
    },
    [DESKTOP_REQUESTS.describeFile]: describeFile,
    [DESKTOP_REQUESTS.savePosition]: recordPosition,
    [DESKTOP_REQUESTS.saveTracks]: saveTracks,
    [DESKTOP_REQUESTS.openDownload]: ({ downloadId }) => playback.open({ downloadId }),
    [DESKTOP_REQUESTS.playbackLeft]: ({ fileId }) => {
      playback.playbackLeft({ fileId })
      return DONE
    },
  } as const satisfies DomainHandlers

  const windowHandlers = {
    [DESKTOP_REQUESTS.windowButtons]: ({ isVisible }) => {
      deps.setWindowButtons(isVisible)
      return DONE
    },
    [DESKTOP_REQUESTS.repeatShown]: ({ repeat }) => {
      deps.showRepeat(repeat)
      return DONE
    },
    [DESKTOP_REQUESTS.windowControl]: ({ action }) => {
      deps.controlWindow(action)
      return DONE
    },
    [DESKTOP_REQUESTS.startWindowResize]: ({ edge, x, y }) => {
      deps.startWindowResize({ edge, at: { x, y } })
      return DONE
    },
    [DESKTOP_REQUESTS.moveWindowResize]: ({ x, y }) => {
      deps.moveWindowResize({ to: { x, y } })
      return DONE
    },
  } as const satisfies DomainHandlers

  const outputHandlers = {
    [DESKTOP_REQUESTS.readOutput]: async () => ({
      type: DESKTOP_REPLIES.output,
      ...(await deps.output.read()),
    }),
    [DESKTOP_REQUESTS.writeOutput]: async ({ output }) => {
      await deps.output.write(pickOutput(output))
      return DONE
    },
  } as const satisfies DomainHandlers

  const updateHandlers = {
    [DESKTOP_REQUESTS.readUpdates]: () => ({
      type: DESKTOP_REPLIES.updates,
      status: deps.updates.status(),
    }),
    [DESKTOP_REQUESTS.setUpdateCheck]: ({ isEnabled }) => ({
      type: DESKTOP_REPLIES.updates,
      status: deps.updates.setEnabled(isEnabled),
    }),
    [DESKTOP_REQUESTS.checkForUpdates]: async () => {
      await deps.updates.checkNow()
      return { type: DESKTOP_REPLIES.updates, status: deps.updates.status() }
    },
    [DESKTOP_REQUESTS.openRelease]: async () =>
      (await deps.updates.openRelease()) ? DONE : refused(UPDATE_COPY.noRelease),
  } as const satisfies DomainHandlers

  const { downloads } = deps

  const downloadHandlers = {
    [DESKTOP_REQUESTS.askDownload]: ({ target }) => downloads.ask({ target }),
    [DESKTOP_REQUESTS.confirmDownload]: ({ askId, shouldAutoDelete }) =>
      downloads.confirm({ askId, autoDelete: shouldAutoDelete }),
    [DESKTOP_REQUESTS.declineDownload]: ({ askId }) => downloads.decline({ askId }),
    [DESKTOP_REQUESTS.retryDownloadAsk]: ({ askId }) => downloads.retryAsk({ askId }),
    [DESKTOP_REQUESTS.listDownloads]: () => downloads.list(),
    [DESKTOP_REQUESTS.readSpace]: () => downloads.readSpace(),
    [DESKTOP_REQUESTS.setDownloadDefaults]: ({ shouldAutoDelete }) =>
      downloads.setDefaults({ autoDelete: shouldAutoDelete }),
    [DESKTOP_REQUESTS.pauseDownload]: ({ downloadId }) => downloads.pause({ downloadId }),
    [DESKTOP_REQUESTS.resumeDownload]: ({ downloadId }) => downloads.resume({ downloadId }),
    [DESKTOP_REQUESTS.retryDownload]: ({ downloadId }) => downloads.retry({ downloadId }),
    [DESKTOP_REQUESTS.deleteDownload]: ({ downloadId }) => downloads.remove({ downloadId }),
    [DESKTOP_REQUESTS.setDownloadAutoDelete]: ({ downloadId, shouldAutoDelete }) =>
      downloads.setAutoDelete({ downloadId, autoDelete: shouldAutoDelete }),
    [DESKTOP_REQUESTS.pauseAllDownloads]: () => downloads.pauseAll(),
    [DESKTOP_REQUESTS.resumeAllDownloads]: () => downloads.resumeAll(),
    [DESKTOP_REQUESTS.deleteAllDownloads]: () => downloads.removeAll(),
    [DESKTOP_REQUESTS.showDownloadsFolder]: () => downloads.showFolder(),
  } as const satisfies DomainHandlers

  // The account, its servers and their titles, and the links that name them.
  const serverHandlers = {
    [DESKTOP_REQUESTS.accountToken]: ({ session }) =>
      deps.account.set(session) ? DONE : refused(MESSAGES.badSession),
    [DESKTOP_REQUESTS.playTitle]: ({ mediaId, at, next }) =>
      deps.titles.play({ mediaId, at, next }),
    [DESKTOP_REQUESTS.useServer]: ({ serverId }) => deps.servers.use(serverId),
    [DESKTOP_REQUESTS.checkServer]: async ({ origin }) => {
      const checked = await deps.servers.check(origin)
      if (!checked.ok) return refused(DIRECTORY_MESSAGES.unreachable)
      return { type: DESKTOP_REPLIES.server, serverId: checked.serverId }
    },
    [DESKTOP_REQUESTS.serverLibraries]: async ({ serverId }) => {
      const libraries = await deps.servers.librariesOf(serverId)
      if (libraries === null) return refused(DIRECTORY_MESSAGES.unreachable)
      return { type: DESKTOP_REPLIES.libraries, libraries }
    },
    [DESKTOP_REQUESTS.openLink]: ({ link }) => deps.links.open({ link }),
  } as const satisfies DomainHandlers

  const handlers: Handlers<RequestType> = {
    ...pageHandlers,
    ...windowHandlers,
    ...outputHandlers,
    ...updateHandlers,
    ...downloadHandlers,
    ...serverHandlers,
  }

  const run = <K extends RequestType>({ type, request }: RunProps<K>) => handlers[type](request)

  const handle = async (request: unknown): Promise<DesktopReply> => {
    if (!isDesktopRequest(request)) return refused(MESSAGES.unknownRequest)
    try {
      return await run({ type: request.type, request })
    } catch (error) {
      return failed(error)
    }
  }

  const openLinks = async (links: readonly string[]): Promise<DesktopReply> => {
    try {
      return await deps.links.openBatch(links)
    } catch (error) {
      return failed(error)
    }
  }

  return { handle, openLinks }
}
