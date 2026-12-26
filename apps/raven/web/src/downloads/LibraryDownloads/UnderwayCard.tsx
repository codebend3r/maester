import {
  DOWNLOAD_STATUS_KINDS,
  type DownloadStatus,
  type DownloadView,
  durationLabelOf,
  secondsLeftOf,
} from '@raven/core'
import { BUTTON_TONES, Button } from '@raven/ui'
import { type ComponentType, useId } from 'react'
import { DOWNLOAD_ROW_COPY } from '@/downloads/DownloadsPage/copy'
import { bytesOnDisk } from '@/downloads/bytesOnDisk'
import { ACTION_BUTTONS, ROW_PLAYS, useRowAction } from '@/downloads/DownloadsPage/rowActions'
import { STOPPED_LINES } from '@/downloads/DownloadsPage/stoppedLines'
import { UnderwayFace } from '@/downloads/LibraryDownloads/cardFaces'
import { LIBRARY_DOWNLOADS_COPY } from '@/downloads/LibraryDownloads/copy'
import { DeletableItem } from '@/downloads/LibraryDownloads/DeletableItem'
import styles from '@/downloads/LibraryDownloads/LibraryDownloads.module.scss'
import { useDownloadSpeed } from '@/downloads/useDownloadSpeed'

type StandingProps = { view: DownloadView }

// How far along, how fast and how long is left, as one line of figures.
const Downloading = ({ view }: StandingProps) => {
  const speed = useDownloadSpeed(view.downloadId)
  const bytes = bytesOnDisk(view)
  const left = secondsLeftOf({ remaining: view.size - bytes, bytesPerSecond: speed })
  return (
    <span>
      {LIBRARY_DOWNLOADS_COPY.progress({
        downloaded: DOWNLOAD_ROW_COPY.downloadedOf({ bytes, size: view.size }),
        speed: speed === null ? DOWNLOAD_ROW_COPY.starting : DOWNLOAD_ROW_COPY.speed(speed),
        left: left === null ? null : durationLabelOf(left),
      })}
    </span>
  )
}

const Nothing = () => null

// Where a download that is not here yet stands; one that is has a title's card instead.
const STANDINGS = {
  ...STOPPED_LINES,
  [DOWNLOAD_STATUS_KINDS.downloading]: Downloading,
  [DOWNLOAD_STATUS_KINDS.ready]: Nothing,
} as const satisfies Record<DownloadStatus['kind'], ComponentType<StandingProps>>

const NO_PLAY = { kind: ROW_PLAYS.none } as const

type UnderwayCardProps = { view: DownloadView; onDeleted: () => void }

// A download on its way, waiting, paused or failed: what it is, where it stands, and its one action beside Delete.
export const UnderwayCard = ({ view, onDeleted }: UnderwayCardProps) => {
  const lineId = useId()
  const { action, act } = useRowAction({ view, play: NO_PLAY })
  const { icon, label: actionLabel } = ACTION_BUTTONS[action]
  const Standing = STANDINGS[view.status.kind]
  return (
    <DeletableItem view={view} className={styles.card} onDeleted={onDeleted}>
      {(deleteButton) => (
        <UnderwayFace view={view} lineId={lineId} standing={<Standing view={view} />}>
          <Button
            tone={BUTTON_TONES.ghost}
            icon={icon}
            aria-label={DOWNLOAD_ROW_COPY.actionLabel({ action: actionLabel, label: view.label })}
            onClick={act}
          />
          {deleteButton}
        </UnderwayFace>
      )}
    </DeletableItem>
  )
}
