import {
  DESKTOP_REQUESTS,
  DOWNLOAD_TARGET_KINDS,
  type DownloadTarget,
  downloadLinkFor,
} from '@raven/core'
import { usePlayerPrefs } from '@raven/ui/headless'
import { useRef, useState } from 'react'
import { askMain } from '@/desktop/client'
import { useOpenReply } from '@/desktop/openReply'
import type { DownloadsHost } from '@/downloads/host'
import { ravenPlayer } from '@/lib/ravenPlayer'
import { useDownloadsHostOrNone } from '@/stores/downloadsHost'

// Where a Download hands the title: the page's own downloads, Raven beside the browser, or nowhere; `unsupported` is a title the host keeps none of.
export const DOWNLOAD_WAYS = {
  host: 'host',
  link: 'link',
  unsupported: 'unsupported',
  none: 'none',
} as const

export type DownloadWay = (typeof DOWNLOAD_WAYS)[keyof typeof DOWNLOAD_WAYS]

type DownloadTargetProps = { target: DownloadTarget }

// The page's downloads host asked for a title: the ask itself, and whether one is on its way.
type AskDownload = { ask: () => Promise<void>; isAsking: boolean }

/**
 * Asks the page's downloads host for the title, which reads it and opens what it answers (the
 * dialog that confirms, or why not). One ask at a time: a second press while the host reads the
 * title would ask twice.
 */
export const useAskDownload = ({ target }: DownloadTargetProps): AskDownload => {
  const host = useDownloadsHostOrNone()
  const openReply = useOpenReply()
  const isAskingNow = useRef(false)
  const [isAsking, setIsAsking] = useState(false)
  const ask = async () => {
    if (isAskingNow.current || host === null) return
    isAskingNow.current = true
    setIsAsking(true)
    const reply = await askMain({
      client: host,
      request: { type: DESKTOP_REQUESTS.askDownload, target },
    })
    isAskingNow.current = false
    setIsAsking(false)
    openReply(reply)
  }
  return { ask, isAsking }
}

// Hands the title to the installed Raven, by the `raven://download` link it opens.
export const openInRaven = ({ target }: DownloadTargetProps): void =>
  ravenPlayer.open(downloadLinkFor({ origin: window.location.origin, target }))

const isMusicTarget = ({ kind }: DownloadTarget): boolean =>
  kind === DOWNLOAD_TARGET_KINDS.album || kind === DOWNLOAD_TARGET_KINDS.playlist

type DownloadWayOfProps = {
  host: DownloadsHost | null
  target: DownloadTarget
  isDolbyVisionOnly: boolean
  opensInRavenPlayer: boolean
}

const downloadWayOf = ({
  host,
  target,
  isDolbyVisionOnly,
  opensInRavenPlayer,
}: DownloadWayOfProps): DownloadWay => {
  if (host !== null && isDolbyVisionOnly && !host.canKeepDolbyVision) {
    return DOWNLOAD_WAYS.unsupported
  }
  if (host !== null && (host.canKeepMusic || !isMusicTarget(target))) return DOWNLOAD_WAYS.host
  // Only what the page's own host does not keep goes to Raven beside the browser, where it is installed.
  return opensInRavenPlayer ? DOWNLOAD_WAYS.link : DOWNLOAD_WAYS.none
}

export type UseDownloadWayProps = {
  target: DownloadTarget
  // The title is one video in Dolby Vision profile 5, which only some hosts keep; a title of many files leaves it out.
  isDolbyVisionOnly?: boolean
}

// Where a title's Download hands it on this page: the host, the installed Raven, or nowhere.
export const useDownloadWay = ({
  target,
  isDolbyVisionOnly = false,
}: UseDownloadWayProps): DownloadWay => {
  const host = useDownloadsHostOrNone()
  const opensInRavenPlayer = usePlayerPrefs((prefs) => prefs.opensInRavenPlayer)
  return downloadWayOf({ host, target, isDolbyVisionOnly, opensInRavenPlayer })
}
