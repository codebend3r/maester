import { KINDS, LIBRARY_KINDS, type Library } from '@raven/core'
import { Button } from '@raven/ui'
import { LibrarySlot } from '@/components/LibrarySlot/LibrarySlot'
import { BackButton } from '@/components/BackButton/BackButton'
import { LibraryIcon } from '@/components/LibraryIcon/LibraryIcon'
import { RatingsStatus } from '@/components/RatingsStatus/RatingsStatus'
import { ScanStatus } from '@/components/ScanStatus/ScanStatus'
import { LIBRARY_COPY } from '@/pages/LibraryPage/copy'
import styles from '@/pages/LibraryPage/LibraryPage.module.scss'
import { COMMON_COPY } from '@/lib/copy'
import { APP_PATHS } from '@/lib/appPaths'
import type { useManagePanel } from '@/pages/LibraryPage/useManagePanel'
import { LIBRARY_SLOTS } from '@/stores/librarySlots'

const count = new Intl.NumberFormat()

type LibraryHeaderProps = {
  titleId: string
  library: Library
  manage: ReturnType<typeof useManagePanel>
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
}: LibraryHeaderProps) => {
  const { settings } = library
  const unmatched = library.unmatchedCount
  const isMusic = settings.kind === LIBRARY_KINDS.music
  const files = isMusic ? COMMON_COPY.tracks : COMMON_COPY.videos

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
          {COMMON_COPY.separator}
          {files(library.itemCount)}
          {unmatched > 0 && LIBRARY_COPY.notMatchedCount(count.format(unmatched))}
        </p>
        <div className={styles.status}>
          <ScanStatus scan={library.scan} expected={library.itemCount} isMusic={isMusic} />
          <RatingsStatus refresh={library.ratingsRefresh} />
        </div>
      </div>
      <LibrarySlot name={LIBRARY_SLOTS.play} className={styles.play} />
    </header>
  )
}
