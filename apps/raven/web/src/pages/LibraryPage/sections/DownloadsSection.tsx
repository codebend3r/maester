import type { DownloadView } from '@raven/core'
import { keptRead } from '@raven/ui/headless'
import { useRef } from 'react'
import { LIBRARY_DOWNLOADS_COPY } from '@/downloads/LibraryDownloads/copy'
import { bytesOf } from '@/downloads/LibraryDownloads/downloadedTitles'
import { LibraryDownloads } from '@/downloads/LibraryDownloads/LibraryDownloads'
import { LibraryDownloadsSort } from '@/downloads/LibraryDownloads/LibraryDownloadsSort'
import styles from '@/downloads/LibraryDownloads/LibraryDownloads.module.scss'
import { useLibraryDownloads } from '@/downloads/LibraryDownloads/useLibraryDownloads'
import { type SectionProps, SectionQuery } from '@/pages/LibraryPage/sections/sectionParts'
import { useAppHost } from '@/stores/appHost'
import { useComputerName } from '@/stores/desktop'

const hasNone = (views: readonly DownloadView[]): boolean => views.length === 0

// What of the library is downloaded here, with how many files and the room they take over it.
export const DownloadsSection = ({ library, frame }: SectionProps) => {
  const { views, error } = useLibraryDownloads(library.id)
  const { kind: host } = useAppHost()
  const computer = useComputerName()
  // Always on the page, so the focus has somewhere to go once the last download is deleted.
  const section = useRef<HTMLDivElement>(null)
  const held = views ?? []
  // Its count and its sort stand over the cards: a phone's place for tools holds only squares.
  return frame({
    children: (
      <div ref={section} tabIndex={-1} className={styles.section}>
        {held.length > 0 && (
          <div className={styles.toolbar}>
            <p className={styles.held}>
              {LIBRARY_DOWNLOADS_COPY.held({
                count: held.length,
                bytes: bytesOf(held),
                library: library.name,
                host,
                computer,
              })}
            </p>
            <LibraryDownloadsSort />
          </div>
        )}
        <SectionQuery
          query={keptRead<DownloadView[]>({ data: views ?? undefined, error })}
          shape={null}
          isEmpty={hasNone}
          empty={LIBRARY_DOWNLOADS_COPY.empty(library.name)}
        >
          {(downloads) => <LibraryDownloads downloads={downloads} focusOnDelete={section} />}
        </SectionQuery>
      </div>
    ),
  })
}
