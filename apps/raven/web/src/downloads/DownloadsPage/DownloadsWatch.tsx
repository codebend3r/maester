import {
  DOWNLOAD_STATUS_KINDS,
  type DownloadStatus,
  type DownloadView,
  formatBytes,
  DOWNLOAD_ARTWORK_KINDS,
} from '@raven/core'
import { BUTTON_TONES, Button } from '@raven/ui'
import { type ComponentType, type RefObject, useRef } from 'react'
import { DownloadActivity } from '@/downloads/DownloadsPage/DownloadActivity'
import { DownloadArtwork } from '@/downloads/DownloadsPage/DownloadArtwork'
import { DOWNLOAD_ROW_COPY, WATCH_COPY } from '@/downloads/DownloadsPage/copy'
import {
  type DeleteDownload,
  DeleteQuestion,
  DELETE_MODES,
  type DeleteMode,
  useDeleteDownload,
} from '@/downloads/DownloadsPage/DeleteDownload'
import { LibrarySection } from '@/downloads/DownloadsPage/DownloadsShow'
import type { DownloadsSection } from '@/downloads/DownloadsPage/libraries'
import styles from '@/downloads/DownloadsPage/DownloadsWatch.module.scss'
import { sortDownloads } from '@/downloads/DownloadsPage/sortDownloads'
import { usePlayDownload } from '@/downloads/DownloadsPage/usePlayDownload'
import { WaitingText } from '@/downloads/DownloadsPage/WaitingText'
import { handled } from '@/lib/handled'
import { useDownloadSpeed } from '@/downloads/useDownloadSpeed'
import { useCanManage } from '@/lib/management'
import { POSTER_SIZES } from '@/lib/posters'
import { useDownloadsSort } from '@/stores/downloadsSort'

type TileProps = { view: DownloadView }

// A title's second line: the episode or file, when it is not the title itself.
const subtitleOf = ({ label, group }: DownloadView): string | null =>
  label === group.title ? null : label

type TileFaceProps = TileProps

const TileFace = ({ view }: TileFaceProps) => {
  const subtitle = subtitleOf(view)
  return (
    <>
      <span
        className={
          view.artwork.kind === DOWNLOAD_ARTWORK_KINDS.cover
            ? `${styles.poster} ${styles.square}`
            : styles.poster
        }
        aria-hidden="true"
      >
        <DownloadArtwork
          artwork={view.artwork}
          saved={view.pictures.art}
          initial={view.group.title.slice(0, 1)}
          sizes={POSTER_SIZES.grid}
        />
      </span>
      <span className={styles.title}>{view.group.title}</span>
      {subtitle !== null && <span className={styles.subtitle}>{subtitle}</span>}
      <span className={styles.meta}>{formatBytes(view.size)}</span>
    </>
  )
}

const ReadyTile = ({ view }: TileProps) => {
  const play = usePlayDownload()
  return (
    <button
      type="button"
      className={styles.tile}
      aria-label={WATCH_COPY.playLabel(view.label)}
      onClick={() => handled(play(view.downloadId))}
    >
      <TileFace view={view} />
    </button>
  )
}

const PERCENT_OF = 100

type NoteProps = { view: DownloadView }

const DownloadingNote = ({ view }: NoteProps) => {
  const speed = useDownloadSpeed(view.downloadId)
  const { status } = view
  return (
    status.kind === DOWNLOAD_STATUS_KINDS.downloading && (
      <span className={styles.live}>
        <DownloadActivity
          value={status.bytes}
          max={view.size}
          label={DOWNLOAD_ROW_COPY.downloadedOf({ bytes: status.bytes, size: view.size })}
        />
        <span className={styles.speed}>
          {speed === null
            ? DOWNLOAD_ROW_COPY.starting
            : `${Math.floor((status.bytes / view.size) * PERCENT_OF)}% ${DOWNLOAD_ROW_COPY.speed(speed)}`}
        </span>
      </span>
    )
  )
}

const WaitingNote = ({ view }: NoteProps) => <WaitingText downloadId={view.downloadId} />

const PausedNote = ({ view }: NoteProps) =>
  view.status.kind === DOWNLOAD_STATUS_KINDS.paused && (
    <span>{view.status.message ?? DOWNLOAD_ROW_COPY.paused}</span>
  )

const FailedNote = ({ view }: NoteProps) =>
  view.status.kind === DOWNLOAD_STATUS_KINDS.failed && (
    <span>{DOWNLOAD_ROW_COPY.failed(view.status.message)}</span>
  )

const NoNote = () => null

// What a tile that cannot be watched yet says of where its download stands.
const NOTES = {
  [DOWNLOAD_STATUS_KINDS.downloading]: DownloadingNote,
  [DOWNLOAD_STATUS_KINDS.queued]: WaitingNote,
  [DOWNLOAD_STATUS_KINDS.paused]: PausedNote,
  [DOWNLOAD_STATUS_KINDS.failed]: FailedNote,
  [DOWNLOAD_STATUS_KINDS.ready]: NoNote,
} as const satisfies Record<DownloadStatus['kind'], ComponentType<NoteProps>>

const PendingTile = ({ view }: TileProps) => {
  const Note = NOTES[view.status.kind]
  return (
    <div className={`${styles.tile} ${styles.pending}`} title={WATCH_COPY.notReady}>
      <TileFace view={view} />
      <span className={styles.note}>
        <Note view={view} />
      </span>
    </div>
  )
}

// A file that is ready plays on a click; one still on its way shows how far it is.
const TILES = {
  [DOWNLOAD_STATUS_KINDS.ready]: ReadyTile,
  [DOWNLOAD_STATUS_KINDS.downloading]: PendingTile,
  [DOWNLOAD_STATUS_KINDS.queued]: PendingTile,
  [DOWNLOAD_STATUS_KINDS.paused]: PendingTile,
  [DOWNLOAD_STATUS_KINDS.failed]: PendingTile,
} as const satisfies Record<DownloadStatus['kind'], ComponentType<TileProps>>

type CellViewProps = {
  view: DownloadView
  deletion: DeleteDownload
  deleteButton: RefObject<HTMLButtonElement | null>
  cancelButton: RefObject<HTMLButtonElement | null>
  // Whether the viewer is the owner, the one who may delete from the grid.
  canDelete: boolean
}

// The tile, with the owner's Delete over its poster's corner: a button beside the tile's, never in it.
const TileCell = ({ view, deletion, deleteButton, canDelete }: CellViewProps) => {
  const Tile = TILES[view.status.kind]
  return (
    <>
      <Tile view={view} />
      {canDelete && (
        <Button
          ref={deleteButton}
          className={styles.delete}
          tone={BUTTON_TONES.pill}
          icon="trash"
          aria-label={DOWNLOAD_ROW_COPY.deleteLabel(view.label)}
          onClick={deletion.ask}
        />
      )}
    </>
  )
}

// The question before the tile's download is deleted, in the tile's place.
const AskingCell = ({ view, deletion, cancelButton }: CellViewProps) => (
  <DeleteQuestion
    view={view}
    deletion={deletion}
    cancelButton={cancelButton}
    className={styles.asking}
  />
)

const CELL_VIEWS = {
  [DELETE_MODES.view]: TileCell,
  [DELETE_MODES.asking]: AskingCell,
} as const satisfies Record<DeleteMode, ComponentType<CellViewProps>>

type CellProps = Pick<CellViewProps, 'view' | 'canDelete'> & { onDeleted: () => void }

const Cell = ({ view, canDelete, onDeleted }: CellProps) => {
  const cell = useRef<HTMLLIElement>(null)
  const deleteButton = useRef<HTMLButtonElement>(null)
  const cancelButton = useRef<HTMLButtonElement>(null)
  const deletion = useDeleteDownload({
    downloadId: view.downloadId,
    refs: { holder: cell, deleteButton, cancelButton },
    onDeleted,
  })
  const CellView = CELL_VIEWS[deletion.mode]
  return (
    <li ref={cell} className={styles.cell}>
      <CellView
        view={view}
        deletion={deletion}
        deleteButton={deleteButton}
        cancelButton={cancelButton}
        canDelete={canDelete}
      />
    </li>
  )
}

type DownloadsWatchProps = {
  // The videos to show, in one run or a section a library; each is sorted on its own.
  sections: DownloadsSection[]
  // A tile is gone with its buttons, so the page takes the focus.
  onDeleted: () => void
}

/**
 * Every download as a poster in a grid, to play or to see how far it is, in any order a library
 * has: one grid, or one a library under its name, all in the one order.
 */
export const DownloadsWatch = ({ sections, onDeleted }: DownloadsWatchProps) => {
  const sort = useDownloadsSort((state) => state.watch)
  const seed = useDownloadsSort((state) => state.seed)
  const canDelete = useCanManage()
  return (
    <div className={styles.watch}>
      {sections.map(({ key, name, downloads }) => (
        <LibrarySection key={key} name={name}>
          <ul
            className={styles.grid}
            aria-label={name === null ? WATCH_COPY.gridLabel : WATCH_COPY.gridLabelOf(name)}
          >
            {sortDownloads({ downloads, sort, seed }).map((view) => (
              <Cell key={view.downloadId} view={view} canDelete={canDelete} onDeleted={onDeleted} />
            ))}
          </ul>
        </LibrarySection>
      ))}
    </div>
  )
}
