import {
  type DesktopPlatform,
  isPlayerRequest,
  PLAYER_SOURCE_KINDS,
  type PlayerCommand,
  type PlayerEvent,
} from '@raven/core'
import {
  MPV_PROPERTIES,
  MPV_SURFACE_KINDS,
  type Mpv,
  type MpvSurface,
  type NativeTarget,
} from '@raven/mpv'
import { app, BrowserWindow, powerSaveBlocker, screen } from 'electron'
import { NIGHT, showWindowButtons } from '@/main/appWindow'
import type { ConfigStore } from '@/main/desktopConfig'
import type { PagePlayback } from '@/main/downloads/downloadService'
import type { Grants } from '@/main/grants'
import { ELECTRON_EVENTS, errorText } from '@shared/desktop'
import { openLine } from '@/main/log/opens'
import { CLEAR, createActivity } from '@/main/player/activity'
import { displayReading } from '@/main/player/displayOptions'
import { ENGINE_MODES, ENGINE_STATUSES, ENGINE_WORDS, openEngine } from '@/main/player/engine'
import { resolveSourceWith } from '@/main/player/loadTarget'
import type { createMarks } from '@/main/player/marks'
import { readDevices } from '@/main/player/outputOptions'
import {
  createPlayerService,
  type PlayerActivity,
  type PlayerService,
  SERVER_STALL_MS,
} from '@/main/player/playerService'
import { createSleepGuard } from '@/main/player/sleepGuard'
import { fontsDirFor, subtitleLookOptions } from '@/main/player/subtitleLook'
import { attachWindowEngine, engineMode, openAppMpv } from '@/main/player/windowEngine'
import type { MediaRelay } from '@/main/servers/mediaRelay'
import type { ServerSources } from '@/main/servers/serverSources'
import type { Timers } from '@shared/desktop'
import type { Budgets } from '@/main/budgets'
import { IPC_CHANNELS } from '@/shared/hostNames'

export type NativeEngine = { mpv: Mpv; service: PlayerService }
export type WindowPlayer = ReturnType<typeof attachPlayer>

type DisplayOfProps = { window: BrowserWindow; mpv: Mpv }

// The display the window is on, read for mpv; null once mpv is gone.
const displayOf = ({ window, mpv }: DisplayOfProps) => {
  if (window.isDestroyed()) return null
  return displayReading({
    frequency: screen.getDisplayMatching(window.getBounds()).displayFrequency,
    display: () => mpv.display(),
  })
}

type ApplyDisplayToProps = {
  window: BrowserWindow
  engine: NativeEngine
}

const applyDisplayTo = async ({ window, engine }: ApplyDisplayToProps): Promise<void> => {
  const reading = displayOf({ window, mpv: engine.mpv })
  if (reading === null) return
  await engine.service.applyDisplay(reading)
}

type AttachPlayerProps = {
  window: BrowserWindow
  grants: Grants
  config: ConfigStore
  sources: ServerSources
  relay: Pick<MediaRelay, 'closeAll'>
  marks: ReturnType<typeof createMarks>
  budgets: Budgets
  downloads: Pick<PagePlayback, 'sidecarsOf' | 'notePlaying'>
  timers: Timers
  platform: DesktopPlatform
  // The addon build this process loads, or null where Raven has none.
  nativeTarget: NativeTarget | null
  info: (message: string) => void
  warn: (message: string) => void
}

/**
 * One window's player: its engine (opened once, under the page), the port hand-over,
 * what playing does to the window and the display, and the close that waits for mpv.
 */
export const attachPlayer = ({
  window,
  grants,
  config,
  sources,
  relay,
  marks,
  budgets,
  downloads,
  timers,
  platform,
  nativeTarget,
  info,
  warn,
}: AttachPlayerProps) => {
  const mode = engineMode()
  // mpv's events arrive from the moment it opens; the service exists a moment later.
  const sink: { service: PlayerService | null } = { service: null }
  const servers = {
    resolve: async (source: Parameters<ServerSources['resolve']>[0]) => {
      const resolved = await sources.resolve(source)
      if (resolved.ok) info(openLine({ kind: PLAYER_SOURCE_KINDS.server, mediaId: source.mediaId }))
      return resolved
    },
  }
  const resolveFrom = resolveSourceWith({ grants, servers, sidecarsOf: downloads.sidecarsOf })
  /**
   * Told as each load begins, in the order the loads come: a server title that resolves
   * slowly must not clear a download loaded after it.
   */
  const resolveSource: typeof resolveFrom = (source) => {
    downloads.notePlaying({
      fileId: source.kind === PLAYER_SOURCE_KINDS.file ? source.fileId : null,
    })
    return resolveFrom(source)
  }
  const sleepGuard = createSleepGuard({
    start: () => powerSaveBlocker.start('prevent-display-sleep'),
    stop: (id) => powerSaveBlocker.stop(id),
  })
  // The budgets read both halves of the activity, which arrive one callback at a time.
  let latest: PlayerActivity = { isPlaying: false, isShowing: false }
  const activity = createActivity({
    onPlaying: (isPlaying) => {
      sleepGuard.set(isPlaying)
      marks.playing(isPlaying)
      latest = { ...latest, isPlaying }
      budgets.report(latest)
    },
    onShowing: (isShowing) => {
      latest = { ...latest, isShowing }
      budgets.report(latest)
      if (!isShowing) downloads.notePlaying({ fileId: null })
      // The title is gone from the screen, so its relay secret is retired with it.
      if (!isShowing) relay.closeAll()
      if (window.isDestroyed()) return
      window.setBackgroundColor(isShowing ? CLEAR : NIGHT)
      // A page with no video shows the traffic lights, whatever the player last asked for.
      if (!isShowing) showWindowButtons({ window, isVisible: true, platform })
    },
  })

  const surfaceFor = (kind: MpvSurface['kind']): MpvSurface =>
    kind === MPV_SURFACE_KINDS.window ? { kind, handle: window.getNativeWindowHandle() } : { kind }

  const openNative = (surface: MpvSurface): Promise<NativeEngine> =>
    openAppMpv({
      surface,
      nativeTarget,
      options: subtitleLookOptions({
        fontsDir: fontsDirFor({
          isPackaged: app.isPackaged,
          appPath: app.getAppPath(),
          resourcesPath: process.resourcesPath,
        }),
      }),
      onEvent: (event) => {
        if (sink.service !== null) sink.service.receive(event)
      },
      setUp: async (mpv) => {
        // Made before anything can load: it hardens mpv first and refuses loads if that fails.
        const service = createPlayerService({
          mpv,
          resolveSource,
          explain: sources.explain,
          refusedAccount: sources.refusedAccount,
          canChooseAo: mode === ENGINE_MODES.window,
          platform,
          timers,
          serverStallMs: SERVER_STALL_MS,
          onActivity: activity.report,
          onFirstFrame: marks.firstFrame,
          warn,
        })
        sink.service = service
        const engine = { mpv, service: marks.tracking(service) }
        await service.applyOutput({ output: config.read().output, devices: await readDevices(mpv) })
        await applyDisplayTo({ window, engine })
        return engine
      },
    })

  const openLogged = async (surface: MpvSurface): Promise<NativeEngine> => {
    const opened = await openNative(surface)
    const ffmpeg = await opened.mpv
      .read({ name: MPV_PROPERTIES.ffmpegVersion })
      .catch(() => 'unknown')
    info(`video engine ready: ${opened.mpv.version}, FFmpeg ${ffmpeg}`)
    return opened
  }

  /**
   * Why there is no engine, for Copy Diagnostics. The message the engine fell back with, not
   * the error behind it, which the log keeps: a failed dlopen names the addon's path.
   */
  let engineNote: string | null = null
  const attached = attachWindowEngine<PlayerCommand, PlayerEvent, NativeEngine>({
    window,
    channel: IPC_CHANNELS.player,
    isRequest: isPlayerRequest,
    words: ENGINE_WORDS.video,
    open: async () => {
      try {
        const opened = await openEngine({
          mode,
          surfaceFor,
          open: openLogged,
          words: ENGINE_WORDS.video,
          warn: (message) => warn(`Raven could not open its video engine: ${message}`),
        })
        if (opened.status === ENGINE_STATUSES.unavailable) engineNote = opened.message
        return opened
      } catch (error) {
        engineNote = ENGINE_WORDS.video.unavailable
        throw error
      }
    },
    destroyOf: ({ mpv, service }) => {
      service.dispose()
      return mpv.destroy()
    },
    onDied: () => {
      engineNote = ENGINE_WORDS.video.unavailable
    },
    timers,
    warn,
  })
  const { engine } = attached

  const followDisplay = () => {
    const current = engine.current()
    if (current === null) return
    applyDisplayTo({ window, engine: current }).catch((error: unknown) => {
      warn(`Raven could not follow the display: ${errorText(error)}`)
    })
  }
  window.on(ELECTRON_EVENTS.moved, followDisplay)
  window.on(ELECTRON_EVENTS.enterFullScreen, followDisplay)
  window.on(ELECTRON_EVENTS.leaveFullScreen, followDisplay)
  screen.on(ELECTRON_EVENTS.displayAdded, followDisplay)
  screen.on(ELECTRON_EVENTS.displayRemoved, followDisplay)
  screen.on(ELECTRON_EVENTS.displayMetricsChanged, followDisplay)

  /**
   * A crashed page holds no port: put the window back for a page with no video even when the
   * service had nothing left to stop.
   */
  window.webContents.on(ELECTRON_EVENTS.renderProcessGone, () => activity.hide())

  // Each page load starts with no video, whatever the last one left the window showing.
  const connect = () => {
    activity.hide()
    return attached.connect()
  }

  window.on(ELECTRON_EVENTS.closed, () => {
    sleepGuard.set(false)
    marks.playing(false)
    screen.off(ELECTRON_EVENTS.displayAdded, followDisplay)
    screen.off(ELECTRON_EVENTS.displayRemoved, followDisplay)
    screen.off(ELECTRON_EVENTS.displayMetricsChanged, followDisplay)
  })

  return { engine, connect, engineNote: () => engineNote }
}
