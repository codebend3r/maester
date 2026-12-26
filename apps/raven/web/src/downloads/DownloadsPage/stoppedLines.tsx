import { DOWNLOAD_STATUS_KINDS, type DownloadStatus, type DownloadView } from '@raven/core'
import type { ComponentType } from 'react'
import { DOWNLOAD_ROW_COPY } from '@/downloads/DownloadsPage/copy'
import { WaitingText } from '@/downloads/DownloadsPage/WaitingText'

type StoppedLineProps = { view: DownloadView }

const Waiting = ({ view }: StoppedLineProps) => <WaitingText downloadId={view.downloadId} />

const Paused = ({ view: { status } }: StoppedLineProps) =>
  status.kind === DOWNLOAD_STATUS_KINDS.paused && (
    <span>{status.message ?? DOWNLOAD_ROW_COPY.paused}</span>
  )

const Failed = ({ view: { status } }: StoppedLineProps) =>
  status.kind === DOWNLOAD_STATUS_KINDS.failed && (
    <span>{DOWNLOAD_ROW_COPY.failed(status.message)}</span>
  )

type StoppedKind = Exclude<
  DownloadStatus['kind'],
  typeof DOWNLOAD_STATUS_KINDS.downloading | typeof DOWNLOAD_STATUS_KINDS.ready
>

// What a download that is not moving says of itself, in the list, the Watch grid and a library's cards alike.
export const STOPPED_LINES = {
  [DOWNLOAD_STATUS_KINDS.queued]: Waiting,
  [DOWNLOAD_STATUS_KINDS.paused]: Paused,
  [DOWNLOAD_STATUS_KINDS.failed]: Failed,
} as const satisfies Record<StoppedKind, ComponentType<StoppedLineProps>>
