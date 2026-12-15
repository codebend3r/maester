import {
  DESKTOP_REQUESTS,
  DOWNLOAD_ARTWORK_KINDS,
  DOWNLOAD_STATUS_KINDS,
  type DownloadStatus,
  type DownloadView,
  formatBytes,
  isMusicGroup,
} from '@raven/core'
import { BUTTON_TONES, Button, type IconName } from '@raven/ui'
import { type ComponentType, type RefObject, useEffect, useId, useRef, useState } from 'react'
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
import { usePlayDownload } from '@/downloads/DownloadsPage/usePlayDownload'
import { WaitingText } from '@/downloads/DownloadsPage/WaitingText'
import { useDownloadSpeed } from '@/downloads/useDownloadSpeed'
import { POSTER_SIZES } from '@/lib/posters'
import { watchedLabel } from '@/downloads/watched'
import styles from '@/downloads/DownloadsPage/DownloadsPage.module.scss'
import { COMMON_COPY } from '@/lib/copy'
import { useDownloadsHost } from '@/stores/downloadsHost'

// The one action a row's status allows beside Delete.
const ROW_ACTIONS = { play: 'play', pause: 'pause', resume: 'resume', retry: 'retry' } as const

type RowAction = (typeof ROW_ACTIONS)[keyof typeof ROW_ACTIONS]

// Each action's button: its words and its icon.
const ACTION_BUTTONS = {
  [ROW_ACTIONS.play]: { label: COMMON_COPY.play, icon: 'play' },
  [ROW_ACTIONS.pause]: { label: COMMON_COPY.pause, icon: 'pause' },
  [ROW_ACTIONS.resume]: { label: DOWNLOAD_ROW_COPY.resume, icon: 'download' },
  [ROW_ACTIONS.retry]: { label: DOWNLOAD_ROW_COPY.retry, icon: 'rescan' },
} as const satisfies Record<RowAction, { label: string; icon: IconName }>

// The action each status allows: Play once ready, Pause while it waits or runs, then Resume or Retry.
const STATUS_ACTIONS = {
  [DOWNLOAD_STATUS_KINDS.ready]: ROW_ACTIONS.play,
  [DOWNLOAD_STATUS_KINDS.queued]: ROW_ACTIONS.pause,
  [DOWNLOAD_STATUS_KINDS.downloading]: ROW_ACTIONS.pause,
  [DOWNLOAD_STATUS_KINDS.paused]: ROW_ACTIONS.resume,
  [DOWNLOAD_STATUS_KINDS.failed]: ROW_ACTIONS.retry,
} as const satisfies Record<DownloadStatus['kind'], RowAction>

const actionOf = (status: DownloadStatus): RowAction => STATUS_ACTIONS[status.kind]

// The request each action but Play sends main.
const ACTION_REQUESTS = {
  [ROW_ACTIONS.pause]: DESKTOP_REQUESTS.pauseDownload,
  [ROW_ACTIONS.resume]: DESKTOP_REQUESTS.resumeDownload,
  [ROW_ACTIONS.retry]: DESKTOP_REQUESTS.retryDownload,
} as const satisfies Record<Exclude<RowAction, typeof ROW_ACTIONS.play>, string>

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

type QueuedLineProps = StatusLineProps

const QueuedLine = ({ view }: QueuedLineProps) => <WaitingText downloadId={view.downloadId} />

type PausedLineProps = StatusLineProps

const PausedLine = ({ view }: PausedLineProps) =>
  view.status.kind === DOWNLOAD_STATUS_KINDS.paused && (
    <span>{view.status.message ?? DOWNLOAD_ROW_COPY.paused}</span>
  )

type FailedLineProps = StatusLineProps

const FailedLine = ({ view }: FailedLineProps) =>
  view.status.kind === DOWNLOAD_STATUS_KINDS.failed && (
    <span>{DOWNLOAD_ROW_COPY.failed(view.status.message)}</span>
  )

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

// What Play does on a ready row: opens a video in the player, or queues a track with its group.
export const ROW_PLAYS = { player: 'player', queue: 'queue', none: 'none' } as const

/**
 * `none` is a ready track of a server Raven no longer holds, which the music engine has nothing
 * to queue it by, so its row shows no Play.
 */
export type RowPlay =
  | { kind: typeof ROW_PLAYS.player }
  | { kind: typeof ROW_PLAYS.queue; play: () => void }
  | { kind: typeof ROW_PLAYS.none }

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
  [DOWNLOAD_STATUS_KINDS.downloading]: DownloadingLine,
  [DOWNLOAD_STATUS_KINDS.queued]: QueuedLine,
  [DOWNLOAD_STATUS_KINDS.paused]: PausedLine,
  [DOWNLOAD_STATUS_KINDS.failed]: FailedLine,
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
  deleteButton: RefObject<HTMLButtonElement | null>
  cancelButton: RefObject<HTMLButtonElement | null>
  onAct: () => void
  onAutoDelete: (shouldAutoDelete: boolean) => void
}

type AskingRowProps = RowViewProps

// The question before the download is deleted.
const AskingRow = ({ view, deletion, cancelButton }: AskingRowProps) => (
  <DeleteQuestion
    view={view}
    deletion={deletion}
    cancelButton={cancelButton}
    className={styles.asking}
  />
)

type ViewingRowProps = RowViewProps

// The download: what it is, where it stands, and what can be done with it.
const ViewingRow = ({
  view,
  ids,
  action,
  hasAction,
  canAutoDelete,
  deletion,
  deleteButton,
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
          onClick={deletion.ask}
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
  const playDownload = usePlayDownload()
  const ids = { label: useId(), status: useId() }
  const { downloadId } = view
  const row = useRef<HTMLLIElement>(null)
  const deleteButton = useRef<HTMLButtonElement>(null)
  const cancelButton = useRef<HTMLButtonElement>(null)
  const deletion = useDeleteDownload({
    downloadId,
    refs: { holder: row, deleteButton, cancelButton },
    onDeleted,
  })
  const action = actionOf(view.status)
  const hasAction = action !== ROW_ACTIONS.play || play.kind !== ROW_PLAYS.none
  const RowView = ROW_VIEWS[deletion.mode]

  // A track plays in the music engine, which finds its file, so it needs no grant and no server.
  const playRow = async (): Promise<unknown> => {
    switch (play.kind) {
      case ROW_PLAYS.player:
        return playDownload(downloadId)
      case ROW_PLAYS.queue:
        return play.play()
      case ROW_PLAYS.none:
        return undefined
      default: {
        const unreachable: never = play
        return unreachable
      }
    }
  }

  const act = async (): Promise<unknown> =>
    action === ROW_ACTIONS.play ? playRow() : change({ type: ACTION_REQUESTS[action], downloadId })

  return (
    <li ref={row} className={styles.card}>
      <RowView
        view={view}
        ids={ids}
        action={action}
        hasAction={hasAction}
        canAutoDelete={host.canAutoDelete}
        deletion={deletion}
        deleteButton={deleteButton}
        cancelButton={cancelButton}
        onAct={() => handled(act())}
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
