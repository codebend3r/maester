import {
  cardMarkOf,
  DOWNLOAD_STATUS_KINDS,
  type DownloadView,
  downloadedEpisodeOf,
  formatBytes,
  seasonLabel,
  sharedResolutionOf,
} from '@raven/core'
import { BUTTON_TONES, Button, ResolutionChip } from '@raven/ui'
import type { ReactNode } from 'react'
import { bytesOnDisk } from '@/downloads/bytesOnDisk'
import { DownloadActivity } from '@/downloads/DownloadsPage/DownloadActivity'
import { LIBRARY_DOWNLOADS_COPY } from '@/downloads/LibraryDownloads/copy'
import { type DownloadedTitle, titleLineOf } from '@/downloads/LibraryDownloads/downloadedTitles'
import styles from '@/downloads/LibraryDownloads/LibraryDownloads.module.scss'
import { TitleArt } from '@/downloads/LibraryDownloads/TitleArt'
import { COMMON_COPY } from '@/lib/copy'

// The looks of a library's download cards, apart from what their buttons do, so the design page draws the same ones.

// What the file is under its title: "S1.E1 Coasts", or nothing for a file named as its title.
const fileNameOf = ({ group, label }: DownloadView): string | null => {
  const episode = downloadedEpisodeOf({ group, label })
  if (episode !== null) return [cardMarkOf(episode), episode.name].join(' ')
  return label === group.title ? null : label
}

type UnderwayFaceProps = {
  view: DownloadView
  // Names the gauge by the line that says where it stands.
  lineId: string
  standing: ReactNode
  children: ReactNode
}

// A download that is not here yet: its picture, its name, where it stands and its gauge while it moves.
export const UnderwayFace = ({ view, lineId, standing, children }: UnderwayFaceProps) => {
  const fileName = fileNameOf(view)
  return (
    <div className={styles.underway}>
      <TitleArt view={view} />
      <h3 className={styles.name}>{view.group.title}</h3>
      <p id={lineId} className={styles.standing}>
        {fileName !== null && <span>{fileName}</span>}
        {standing}
      </p>
      {view.status.kind === DOWNLOAD_STATUS_KINDS.downloading && (
        <div className={styles.progress}>
          <DownloadActivity value={bytesOnDisk(view)} max={view.size} labelledBy={lineId} />
        </div>
      )}
      <div className={styles.tools}>{children}</div>
    </div>
  )
}

type TitleHeadProps = {
  title: DownloadedTitle
  first: DownloadView
  headingId: string
  children: ReactNode
}

// A title's picture, its name over what of it is here, and what can be done with all of it.
export const TitleHead = ({ title, first, headingId, children }: TitleHeadProps) => {
  const resolution = sharedResolutionOf(title.views.map(({ facts }) => facts.pixels))
  return (
    <div className={styles.head}>
      <TitleArt view={first} />
      <h3 id={headingId} className={styles.name}>
        {title.group.title}
      </h3>
      <p className={styles.line}>{titleLineOf(title)}</p>
      {resolution !== null && (
        <p className={styles.chips}>
          <ResolutionChip resolution={resolution} />
        </p>
      )}
      <div className={styles.tools}>{children}</div>
    </div>
  )
}

type PlayTitleProps = { title: DownloadedTitle; onPlay: () => void }

export const PlayTitle = ({ title: { group, season }, onPlay }: PlayTitleProps) => (
  <Button
    tone={BUTTON_TONES.primary}
    icon="play"
    aria-label={LIBRARY_DOWNLOADS_COPY.playTitle({
      title: group.title,
      season: season === null ? null : seasonLabel(season),
    })}
    onClick={onPlay}
  >
    {COMMON_COPY.play}
  </Button>
)

type FileLineProps = {
  // Where the file stands in its title: "S3.E1", or a track's number.
  mark: string | null
  name: string
  size: number
  children: ReactNode
}

// One file under its title: its place, its name, its size, and its buttons at the end.
export const FileLine = ({ mark, name, size, children }: FileLineProps) => (
  <div className={styles.fileLine}>
    <span className={styles.mark}>{mark}</span>
    <span className={styles.fileName}>{name}</span>
    <span className={styles.size}>{formatBytes(size)}</span>
    <div className={styles.fileTools}>{children}</div>
  </div>
)
