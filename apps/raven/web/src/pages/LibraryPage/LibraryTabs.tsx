import { useQuery } from '@tanstack/react-query'
import type { Library } from '@raven/core'
import { Icon } from '@raven/ui'
import { Link, useNavigate } from 'react-router-dom'
import { useLibraryDownloads } from '@/downloads/LibraryDownloads/useLibraryDownloads'
import { libraryCountsQuery, playlistsQuery } from '@/lib/queries'
import {
  LIBRARY_SECTIONS,
  type LibrarySection,
  SECTIONS,
  type Tallies,
  countText,
  hasSection,
  isListed,
  listedCount,
  sectionPath,
  sectionsFor,
} from '@/pages/LibraryPage/librarySections'
import { COMMON_COPY } from '@/lib/copy'
import { LIBRARY_COPY } from '@/pages/LibraryPage/copy'
import styles from '@/pages/LibraryPage/LibraryPage.module.scss'

type LibraryTabsProps = {
  library: Library
  current: LibrarySection
}

/**
 * The library's tabs its type has, down the page's rail: each a link to its
 * own address, the open one marked, with its icon and the count of what it
 * holds, the account's own counts (and a music library's playlists, the
 * Playlists tab's own list) once they come, and none while they are on their
 * way or failed. A page too narrow for the rail lays them out as pills that
 * wrap onto rows, and a phone has one picker of them instead, so they never
 * scroll sideways. The header already says the library's counts aloud, so
 * beside the tabs they are for the eye. The tabs replace the address rather
 * than stack on it, so Back leaves the library.
 */
export const LibraryTabs = ({ library, current }: LibraryTabsProps) => {
  const counts = useQuery(libraryCountsQuery(library.id))
  const playlists = useQuery({
    ...playlistsQuery,
    enabled: hasSection({ kind: library.settings.kind, section: LIBRARY_SECTIONS.playlists }),
  })
  const downloads = useLibraryDownloads(library.id)
  const tallies: Partial<Tallies> = {
    itemCount: library.itemCount,
    unmatchedCount: library.unmatchedCount,
    ...counts.data,
    listed: listedCount({ library, counts: counts.data }),
    ...(playlists.data && { playlists: playlists.data.length }),
    downloads: downloads.views?.length ?? 0,
  }
  const navigate = useNavigate()
  const listed = sectionsFor(library.settings.kind)
    // The open tab stays while it is read, though its last entry has just gone.
    .filter((section) => section === current || isListed({ section, tallies }))
    .map((section) => ({ section, text: countText({ section, tallies }) }))
  // The picker's choice, opened in place of this tab as a link's is.
  const open = async (value: string) => {
    const picked = listed.find(({ section }) => section === value)
    if (!picked) return
    await navigate(sectionPath({ libraryId: library.id, section: picked.section }), {
      replace: true,
    })
  }
  return (
    <nav aria-label={LIBRARY_COPY.sections} className={styles.tabsNav}>
      <p className={styles.railLabel} aria-hidden="true">
        {LIBRARY_COPY.browse}
      </p>
      <ul className={styles.tabs}>
        {listed.map(({ section, text }) => (
          <li key={section} className={styles.tabItem}>
            <Link
              to={sectionPath({ libraryId: library.id, section })}
              replace
              className={styles.tab}
              aria-current={section === current ? 'page' : undefined}
            >
              <Icon name={SECTIONS[section].icon} size="1.15em" />
              <span className={styles.tabLabel}>{SECTIONS[section].label}</span>
              {text != null && (
                <span className={styles.tabCount} aria-hidden="true">
                  {text}
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
      <label className={styles.tabPicker}>
        <span className="visually-hidden">{LIBRARY_COPY.section}</span>
        <span className={styles.tabPickerIcon}>
          <Icon name={SECTIONS[current].icon} size={18} />
        </span>
        <select
          className={styles.tabSelect}
          value={current}
          onChange={(event) => void open(event.target.value)}
        >
          {listed.map(({ section, text }) => (
            <option key={section} value={section}>
              {SECTIONS[section].label}
              {text != null && `${COMMON_COPY.separator}${text}`}
            </option>
          ))}
        </select>
      </label>
    </nav>
  )
}
