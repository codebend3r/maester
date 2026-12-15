import {
  DOWNLOAD_STATUS_KINDS,
  type DownloadView,
  PLAYER_SOURCE_KINDS,
  resumeAtFor,
} from '@raven/core'
import { createProgressSaver } from '@raven/ui'
import { Player } from '@/player/Player'
import { useLeaveFullscreen } from '@/player/useStageChrome'
import {
  ENGINE_KINDS,
  type FileSubtitles,
  type PlayerServices,
  useHostPlayer,
  NO_HOST_EXTRAS,
  NO_TITLE_EXTRAS,
  KeyedView,
  type ViewOf,
  type ViewsOf,
} from '@raven/ui/headless'
import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { BROWSER_PLAY_COPY } from '@/browserDownloads/BrowserPlayPage/copy'
import { BROWSER_DOWNLOAD_COPY } from '@/browserDownloads/copy'
import type { BrowserDownloads, PlayableDownload } from '@/browserDownloads/engine'
import { useVisibleDownloads } from '@/downloads/DownloadsPage/useVisibleDownloads'
import { PlayerMessage } from '@/player/PlayerMessage'
import { DownloadPlayRoute } from '@/downloads/DownloadPlayRoute'
import { api } from '@/lib/api'
import { useBrowserDownloads } from '@/stores/browserDownloads'
import { useServerReach } from '@/stores/serverReach'
import { DOWNLOADS_PATHS } from '@/downloads/paths'

// Whether the server answers now, read as each report is made, not when the player opened.
const isReached = (): boolean => !useServerReach.getState().isOffline

type ServicesForProps = { engine: BrowserDownloads; download: PlayableDownload }

/**
 * A download's services. Where it was left is kept with the download, so it resumes with no
 * server; while the server answers, the play and each position also go to it as a watch page's
 * do, and what is watched out of its reach stays on this browser alone.
 */
const servicesFor = ({ engine, download }: ServicesForProps): PlayerServices => {
  const { downloadId, media } = download
  const saver =
    media === null
      ? null
      : createProgressSaver({ send: (report) => api.saveProgress({ id: media.id, ...report }) })
  // The share watched needs the length, which only the player learns of a file.
  const length: { seconds: number | null } = { seconds: media?.duration ?? null }
  const keep = (position: number): void =>
    engine.savePosition({ downloadId, position, duration: length.seconds })
  return {
    ...NO_HOST_EXTRAS,
    title: {
      ...NO_TITLE_EXTRAS,
      label: download.label,
      logo: download.logo,
      context: BROWSER_PLAY_COPY.downloaded,
      duration: media?.duration ?? null,
      resumeAt:
        media === null
          ? download.resumeAt
          : resumeAtFor({ at: 0, media: { ...media, position: download.resumeAt } }),
      backTo: DOWNLOADS_PATHS.page,
      next: null,
    },
    progress: {
      started: () => {
        if (media !== null && isReached()) api.recordPlay(media.id).catch(() => undefined)
      },
      save: (report) => {
        keep(report.position)
        if (isReached()) saver?.save(report)
      },
      left: keep,
      duration: (seconds) => {
        length.seconds = seconds
      },
    },
    posterUrl: null,
    escape: null,
  }
}

type PlayingProps = { engine: BrowserDownloads; download: PlayableDownload; url: string }

// The browser's own video on the file's object URL, hosted for as long as it plays.
const Playing = ({ engine, download, url }: PlayingProps) => {
  const services = useMemo(() => servicesFor({ engine, download }), [engine, download])
  // The subtitles saved with the download, since a browser draws none of an MP4's own.
  const subtitles = useMemo<FileSubtitles>(
    () => ({
      tracks: download.subtitles,
      read: (trackId) => engine.cues({ downloadId: download.downloadId, trackId }),
    }),
    [engine, download],
  )
  const isHosting = useHostPlayer(services)
  return (
    isHosting && (
      <Player
        engine={{
          kind: ENGINE_KINDS.html,
          source: { kind: PLAYER_SOURCE_KINDS.file, url, subtitles },
        }}
      />
    )
  )
}

type Opened = { download: PlayableDownload; url: string }

type UseOpenedProps = { engine: BrowserDownloads; downloadId: string; isReady: boolean }

/**
 * The download's file as an object URL, made when the page opens it and let go of when the page
 * leaves, so the browser frees it. The file stays on disk behind the URL: seeking reads it there.
 */
const useOpened = ({ engine, downloadId, isReady }: UseOpenedProps) => {
  const [opened, setOpened] = useState<Opened | null>(null)
  const [refusal, setRefusal] = useState<string | null>(null)

  useEffect(() => {
    if (!isReady) return
    const page = { isOpen: true, url: '' }
    const open = async (): Promise<void> => {
      const playable = engine.playable(downloadId)
      if (!playable.ok) return setRefusal(playable.message)
      const url = await engine.open(downloadId)
      if (url === null) return setRefusal(BROWSER_DOWNLOAD_COPY.fileGone)
      // The page left while the file was found: nothing will play it.
      if (!page.isOpen) return engine.close(url)
      page.url = url
      setOpened({ download: playable.value, url })
    }
    open().catch(() => setRefusal(BROWSER_DOWNLOAD_COPY.fileGone))
    return () => {
      page.isOpen = false
      if (page.url !== '') engine.close(page.url)
      setOpened(null)
    }
  }, [engine, downloadId, isReady])

  return { opened, refusal }
}

type MessageOfProps = {
  // Null for a download the page does not hold, a locked library's included until its PIN is entered.
  view: DownloadView | null
  // Whether the list is whole: read from disk, for the account the page shows.
  isListed: boolean
  refusal: string | null
}

// Why a download does not play; null for one that does, or while the list is still being read.
const messageOf = ({ view, isListed, refusal }: MessageOfProps): string | null => {
  if (view === null) return isListed ? BROWSER_DOWNLOAD_COPY.unknown : null
  return view.status.kind === DOWNLOAD_STATUS_KINDS.ready ? refusal : BROWSER_DOWNLOAD_COPY.notReady
}

const PAGE_KINDS = { playing: 'playing', message: 'message' } as const

type DownloadMessageProps = { message: string | null }

const DownloadMessage = ({ message }: DownloadMessageProps) => (
  <PlayerMessage message={message} fallback={DOWNLOADS_PATHS.page} />
)

type PageViewProps = {
  [PAGE_KINDS.playing]: PlayingProps
  [PAGE_KINDS.message]: DownloadMessageProps
}

const PAGE_VIEWS = {
  [PAGE_KINDS.playing]: Playing,
  [PAGE_KINDS.message]: DownloadMessage,
} as const satisfies ViewsOf<PageViewProps>

type PageViewOfProps = MessageOfProps & { engine: BrowserDownloads; opened: Opened | null }

// The download playing once its file is open, else why it does not play.
const pageViewOf = ({ engine, opened, ...why }: PageViewOfProps): ViewOf<PageViewProps> =>
  opened === null
    ? { key: PAGE_KINDS.message, props: { message: messageOf(why) } }
    : { key: PAGE_KINDS.playing, props: { engine, download: opened.download, url: opened.url } }

type BrowserPlayPageProps = { engine: BrowserDownloads; downloadId: string }

/**
 * A download playing with no server. It reads the same list the Downloads page does, so a
 * private library's download is one it does not hold until the PIN is entered. While the list is still being
 * read from disk the page waits; once it is whole, a download it does not hold is refused, with
 * the way back to Downloads.
 */
const BrowserPlayPage = ({ engine, downloadId }: BrowserPlayPageProps) => {
  useLeaveFullscreen()
  const { visible } = useVisibleDownloads()
  const view = (visible ?? []).find((each) => each.downloadId === downloadId) ?? null
  const isReady = (view?.status.kind ?? null) === DOWNLOAD_STATUS_KINDS.ready
  const { opened, refusal } = useOpened({ engine, downloadId, isReady })
  const isListed = visible !== null && engine.isSettled()
  return (
    <KeyedView<PageViewProps>
      views={PAGE_VIEWS}
      view={pageViewOf({ engine, opened, view, isListed, refusal })}
    />
  )
}

/**
 * A download in the browser's own player, by its id. With no downloads in this browser, no id
 * is one it holds.
 */
export const BrowserPlayRoute = () => {
  const { downloadId } = useParams()
  const engine = useBrowserDownloads((state) => state.engine)
  return (
    <DownloadPlayRoute
      id={engine === null ? undefined : downloadId}
      refusal={BROWSER_PLAY_COPY.notOpenable}
      fallback={DOWNLOADS_PATHS.page}
    >
      {(id) => engine !== null && <BrowserPlayPage engine={engine} downloadId={id} />}
    </DownloadPlayRoute>
  )
}
