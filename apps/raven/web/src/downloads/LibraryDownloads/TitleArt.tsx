import { type DownloadView, isMusicGroup } from '@raven/core'
import { DownloadArtwork } from '@/downloads/DownloadsPage/DownloadArtwork'
import styles from '@/downloads/LibraryDownloads/LibraryDownloads.module.scss'
import { POSTER_SIZES } from '@/lib/posters'

type TitleArtProps = { view: DownloadView }

// A title's poster, or its album's square cover, for the eye alone: its name stands beside it.
export const TitleArt = ({ view: { artwork, pictures, group } }: TitleArtProps) => (
  <span
    className={isMusicGroup(group) ? `${styles.art} ${styles.square}` : styles.art}
    aria-hidden="true"
  >
    <DownloadArtwork
      artwork={artwork}
      saved={pictures.art}
      initial={group.title.slice(0, 1)}
      sizes={POSTER_SIZES.downloadedTitle}
    />
  </span>
)
