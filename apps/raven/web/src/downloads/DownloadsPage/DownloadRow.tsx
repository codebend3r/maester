import {
  DESKTOP_REQUESTS,
  DOWNLOAD_ARTWORK_KINDS,
  DOWNLOAD_STATUS_KINDS,
  type DownloadStatus,
  type DownloadView,
  formatBytes,
  isMusicGroup,
} from '@raven/core'
import { BUTTON_TONES, Button } from '@raven/ui'
import { type ComponentType, useEffect, useId, useState } from 'react'
import { handled } from '@/lib/handled'
import { useChangeDownloads } from '@/downloads/downloadsApi'
import { DOWNLOAD_ROW_COPY } from '@/downloads/DownloadsPage/copy'
import { DownloadActivity } from '@/downloads/DownloadsPage/DownloadActivity'
import { DownloadArtwork } from '@/downloads/DownloadsPage/DownloadArtwork'
import {
  type DeleteDownload,
  DeleteQuestion,
  DELETE_MODES,
  type DeleteMode,
  useDeleteDownload,
} from '@/downloads/DownloadsPage/DeleteDownload'
import {
  ACTION_BUTTONS,
  ROW_ACTIONS,
  type RowAction,
  type RowPlay,
  useRowAction,
} from '@/downloads/DownloadsPage/rowActions'
import { STOPPED_LINES } from '@/downloads/DownloadsPage/stoppedLines'
import { useDownloadSpeed } from '@/downloads/useDownloadSpeed'
import { POSTER_SIZES } from '@/lib/posters'
import { watchedLabel } from '@/downloads/watched'
import styles from '@/downloads/DownloadsPage/DownloadsPage.module.scss'
import { COMMON_COPY } from '@/lib/copy'
import { useDownloadsHost } from '@/stores/downloadsHost'

const MINUTE_MS = 60_000

// How often the line is read again: well inside a minute, so it is never a minute behind.
const DELETES_TICK_MS = 10_000

type DeletesInProps = { at: number }

// How long until a download set to delete once watched goes, in whole minutes rounded up.
const DeletesIn = ({ at }: DeletesInProps) => {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), DELETES_TICK_MS)
    return () => clearInterval(timer)
  }, [])

  const minutes = Math.ceil((at - now) / MINUTE_MS)
  return minutes > 0 && <span>{DOWNLOAD_ROW_COPY.deletesIn(minutes)}</span>
}

type StatusLineProps = { view: DownloadView; textId: string }

type DownloadingLineProps = StatusLineProps

const DownloadingLine = ({ view, textId }: DownloadingLineProps) => {
  const speed = useDownloadSpeed(view.downloadId)
  return (
    view.status.kind === DOWNLOAD_STATUS_KINDS.downloading && (
      <>
        <span id={textId} className={styles.progressText}>
          <span>
            {DOWNLOAD_ROW_COPY.downloadedOf({ bytes: view.status.bytes, size: view.size })}
          </span>
          <span className={styles.speed}>
            {speed === null ? DOWNLOAD_ROW_COPY.starting : DOWNLOAD_ROW_COPY.speed(speed)}
          </span>
        </span>
        <DownloadActivity value={view.status.bytes} max={view.size} labelledBy={textId} />
      </>
    )
  )
}

/**
 * How a row lays out by what it holds: a video is watched and may delete itself once it is, so
 * it shows its share watched and the switch; a track neither, so its actions leave the switch's
 * place out.
 */
const ROW_KINDS = {
  video: { isWatchable: true, actions: styles.actions },
  music: { isWatchable: false, actions: `${styles.actions} ${styles.musicActions}` },
} as const satisfies Record<string, { isWatchable: boolean; actions: string | undefined }>

type RowKindOfProps = DownloadView

const rowKindOf = ({ group }: RowKindOfProps) =>
  isMusicGroup(group) ? ROW_KINDS.music : ROW_KINDS.video

type ReadyLineProps = StatusLineProps

const ReadyLine = ({ view }: ReadyLineProps) =>
  rowKindOf(view).isWatchable && (
    <>
      <progress
        className={styles.gauge}
        max={1}
        value={view.watched ?? 0}
        aria-label={watchedLabel(view.watched)}
      />
      {view.deletesAt !== null && <DeletesIn at={view.deletesAt} />}
    </>
  )

// Where a download stands: its progress, its wait, why it stopped, or how much of it was watched.
const STATUS_LINES = {
  ...STOPPED_LINES,
  [DOWNLOAD_STATUS_KINDS.downloading]: DownloadingLine,
  [DOWNLOAD_STATUS_KINDS.ready]: ReadyLine,
} as const satisfies Record<DownloadStatus['kind'], ComponentType<StatusLineProps>>

// Where a download stands, by its status.
const StatusLine = ({ view, textId }: StatusLineProps) => {
  const Line = STATUS_LINES[view.status.kind]
  return <Line view={view} textId={textId} />
}

type RowViewProps = {
  view: DownloadView
  ids: { label: string; status: string }
  action: RowAction
  // Whether the row shows its action: a ready track of a server Raven no longer holds has none.
  hasAction: boolean
  // Whether the host deletes a download once watched, so the row offers the switch.
  canAutoDelete: boolean
  deletion: DeleteDownload
  onAct: () => void
  onAutoDelete: (shouldAutoDelete: boolean) => void
}

type AskingRowProps = RowViewProps

// The question before the download is deleted.
const AskingRow = ({ view, deletion }: AskingRowProps) => (
  <DeleteQuestion view={view} deletion={deletion} className={styles.asking} />
)

type ViewingRowProps = RowViewProps

// The download: what it is, where it stands, and what can be done with it.
const ViewingRow = ({
  view,
  ids,
  action,
  hasAction,
  canAutoDelete,
  deletion: { deleteButton, ask },
  onAct,
  onAutoDelete,
}: ViewingRowProps) => {
  const { label } = view
  const actionButton = ACTION_BUTTONS[action]
  const kind = rowKindOf(view)
  return (
    <div className={styles.row}>
      <span
        className={
          view.artwork.kind === DOWNLOAD_ARTWORK_KINDS.cover
            ? `${styles.art} ${styles.square}`
            : styles.art
        }
        aria-hidden="true"
      >
        <DownloadArtwork
          artwork={view.artwork}
          saved={view.pictures.art}
          initial={view.group.title.slice(0, 1)}
          sizes={POSTER_SIZES.bar}
        />
      </span>
      <span id={ids.label} className={styles.label}>
        {label}
      </span>
      <span className={styles.size}>{formatBytes(view.size)}</span>
      <p className={styles.status}>
        <StatusLine view={view} textId={ids.status} />
      </p>
      <div className={kind.actions}>
        {hasAction && (
          <Button
            className={styles.act}
            tone={action === ROW_ACTIONS.play ? BUTTON_TONES.primary : BUTTON_TONES.quiet}
            icon={actionButton.icon}
            aria-label={DOWNLOAD_ROW_COPY.actionLabel({ action: actionButton.label, label })}
            onClick={onAct}
          >
            {actionButton.label}
          </Button>
        )}
        {kind.isWatchable && canAutoDelete && (
          <label className={styles.auto}>
            <input
              type="checkbox"
              role="switch"
              checked={view.shouldAutoDelete}
              aria-checked={view.shouldAutoDelete}
              aria-describedby={ids.label}
              onChange={(event) => onAutoDelete(event.target.checked)}
            />
            {COMMON_COPY.deleteOnceWatched}
          </label>
        )}
        <Button
          ref={deleteButton}
          className={styles.remove}
          tone={BUTTON_TONES.ghost}
          icon="trash"
          aria-label={DOWNLOAD_ROW_COPY.deleteLabel(label)}
          onClick={ask}
        />
      </div>
    </div>
  )
}

const ROW_VIEWS = {
  [DELETE_MODES.view]: ViewingRow,
  [DELETE_MODES.asking]: AskingRow,
} as const satisfies Record<DeleteMode, ComponentType<RowViewProps>>

type DownloadRowProps = {
  view: DownloadView
  // What Play does once the row is ready.
  play: RowPlay
  // The row is gone with its buttons, so the page takes the focus.
  onDeleted: () => void
}

// One downloaded file: what it is, where it stands, and what can be done with it.
export const DownloadRow = ({ view, play, onDeleted }: DownloadRowProps) => {
  const host = useDownloadsHost()
  const change = useChangeDownloads()
  const ids = { label: useId(), status: useId() }
  const { downloadId } = view
  const { holder, ...deletion } = useDeleteDownload({ downloadId, onDeleted })
  const { action, hasAction, act } = useRowAction({ view, play })
  const RowView = ROW_VIEWS[deletion.mode]

  return (
    <li ref={holder} className={styles.card}>
      <RowView
        view={view}
        ids={ids}
        action={action}
        hasAction={hasAction}
        canAutoDelete={host.canAutoDelete}
        deletion={deletion}
        onAct={act}
        onAutoDelete={(shouldAutoDelete) =>
          handled(
            change({
              type: DESKTOP_REQUESTS.setDownloadAutoDelete,
              downloadId,
              shouldAutoDelete,
            }),
          )
        }
      />
    </li>
  )
}
