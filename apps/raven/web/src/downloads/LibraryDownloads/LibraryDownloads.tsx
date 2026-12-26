import type { DownloadView } from '@raven/core'
import type { RefObject } from 'react'
import { LIBRARY_DOWNLOADS_COPY } from '@/downloads/LibraryDownloads/copy'
import { libraryDownloadsOf } from '@/downloads/LibraryDownloads/downloadedTitles'
import styles from '@/downloads/LibraryDownloads/LibraryDownloads.module.scss'
import { TitleCard } from '@/downloads/LibraryDownloads/TitleCard'
import { UnderwayCard } from '@/downloads/LibraryDownloads/UnderwayCard'
import { useDownloadsSort } from '@/stores/downloadsSort'

type LibraryDownloadsProps = {
  downloads: readonly DownloadView[]
  // What takes the focus once a card is gone with its buttons.
  focusOnDelete: RefObject<HTMLElement | null>
}

// A library's downloads: a card each for those on their way, then one for each movie, season or album here.
export const LibraryDownloads = ({ downloads, focusOnDelete }: LibraryDownloadsProps) => {
  const sort = useDownloadsSort((state) => state.library)
  const { underway, titles } = libraryDownloadsOf({ downloads, sort })
  const onDeleted = () => focusOnDelete.current?.focus()
  return (
    <div className={styles.lists}>
      {underway.length > 0 && (
        <ul className={styles.cards} aria-label={LIBRARY_DOWNLOADS_COPY.underway}>
          {underway.map((view) => (
            <UnderwayCard key={view.downloadId} view={view} onDeleted={onDeleted} />
          ))}
        </ul>
      )}
      {titles.length > 0 && (
        <ul className={styles.cards} aria-label={LIBRARY_DOWNLOADS_COPY.downloaded}>
          {titles.map((title) => (
            <TitleCard key={title.key} title={title} onDeleted={onDeleted} />
          ))}
        </ul>
      )}
    </div>
  )
}
