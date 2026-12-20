import { useQuery } from '@tanstack/react-query'
import {
  KINDS,
  LIBRARY_KINDS,
  LIBRARY_LISTINGS,
  type Library,
  type LibraryListing,
  listingFor,
} from '@raven/core'
import { Button } from '@raven/ui'
import { BackButton } from '@/components/BackButton/BackButton'
import { LibraryIcon } from '@/components/LibraryIcon/LibraryIcon'
import { RatingsStatus } from '@/components/RatingsStatus/RatingsStatus'
import { ScanStatus } from '@/components/ScanStatus/ScanStatus'
import { LIBRARY_COPY } from '@/pages/LibraryPage/copy'
import styles from '@/pages/LibraryPage/LibraryPage.module.scss'
import { COMMON_COPY } from '@/lib/copy'
import { APP_PATHS } from '@/lib/appPaths'
import { libraryCountsQuery } from '@/lib/queries'
import { listedCount } from '@/pages/LibraryPage/librarySections'
import type { useManagePanel } from '@/pages/LibraryPage/useManagePanel'
import type { Ref } from 'react'

const count = new Intl.NumberFormat()

// What the header counts, by what the library lists: an album library's tracks, a TV library's shows, any other's videos.
const LISTED_WORDS = {
  [LIBRARY_LISTINGS.albums]: COMMON_COPY.tracks,
  [LIBRARY_LISTINGS.shows]: COMMON_COPY.shows,
  [LIBRARY_LISTINGS.media]: COMMON_COPY.videos,
} as const satisfies Record<LibraryListing, (n: number) => string>

type LibraryHeaderProps = {
  titleId: string
  library: Library
  manage: ReturnType<typeof useManagePanel>
  // The page's place for the open tab's Play and Shuffle.
  playPlace: Ref<HTMLDivElement>
}

/**
 * The way back, then the library's name over its type, its counts and how
 * its scan stands, with the page's place for its open tab's Play and Shuffle
 * beside the name. A page too narrow for the rail has Manage here too, which
 * opens what the rail holds under Library: its history, its scans and Edit.
 */
export const LibraryHeader = ({
  titleId,
  library,
  manage: { isOpen, toggle, trigger, panelId },
  playPlace,
}: LibraryHeaderProps) => {
  const { settings } = library
  const unmatched = library.unmatchedCount
  const isMusic = settings.kind === LIBRARY_KINDS.music
  const counts = useQuery(libraryCountsQuery(library.id))
  const words = LISTED_WORDS[listingFor(settings.kind)]
  const listed = listedCount({ library, counts: counts.data })

  return (
    <header className={styles.header}>
      <BackButton
        fallback={{ to: APP_PATHS.libraries, label: COMMON_COPY.libraries }}
        className={styles.ways}
      />
      <Button
        ref={trigger}
        icon="settings"
        className={styles.manage}
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={toggle}
      >
        {LIBRARY_COPY.manage}
      </Button>
      <h1 id={titleId} className={styles.title}>
        <LibraryIcon settings={settings} size="0.6em" className={styles.titleIcon} />
        <span className={styles.name}>{library.name}</span>
      </h1>
      <div className={styles.stats}>
        <p className={styles.count}>
          {KINDS[settings.kind].label}
          {listed != null && (
            <>
              {COMMON_COPY.separator}
              {words(listed)}
            </>
          )}
          {unmatched > 0 && LIBRARY_COPY.notMatchedCount(count.format(unmatched))}
        </p>
        <div className={styles.status}>
          <ScanStatus scan={library.scan} expected={library.itemCount} isMusic={isMusic} />
          <RatingsStatus refresh={library.ratingsRefresh} />
        </div>
      </div>
      <div ref={playPlace} className={styles.play} />
    </header>
  )
}
