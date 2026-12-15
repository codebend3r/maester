import type { DolbyVisionListing } from '@raven/core'
import { Icon } from '@raven/ui'
import { useQuery } from '@tanstack/react-query'
import { MediaGridSkeleton } from '@/components/MediaGrid/MediaGrid'
import { ShowGrid } from '@/components/ShowCard/ShowCard'
import { dolbyVisionQuery } from '@/lib/queries'
import { LIBRARY_COPY } from '@/pages/LibraryPage/copy'
import { SelectTools } from '@/pages/LibraryPage/SelectableCards'
import styles from '@/pages/LibraryPage/LibraryPage.module.scss'
import {
  EntryGrid,
  SectionQuery,
  type LibraryProps,
  type SectionProps,
  libraryCardPicture,
} from '@/pages/LibraryPage/sections/sectionParts'
import { useAppHost } from '@/stores/appHost'

/**
 * What Dolby Vision is and how it plays on this screen, behind an info mark:
 * a browser's limits and the desktop app as the way round them, or, in the
 * desktop app, that it plays every format.
 */
const DolbyVisionNote = () => {
  const { kind } = useAppHost()
  const note = LIBRARY_COPY.dolbyVisionNote
  return (
    <aside className={styles.dolbyVisionNote}>
      <span className={styles.dolbyVisionMark}>
        <Icon name="info" />
      </span>
      <div className={styles.dolbyVisionWords}>
        <p className={styles.dolbyVisionWhat}>{note.what}</p>
        {note[kind].map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
    </aside>
  )
}

type DolbyVisionListingViewProps = LibraryProps & { listing: DolbyVisionListing }

// Why the tab is there, then its shows, each with how many episodes are Dolby Vision, then its other files.
const DolbyVisionListingView = ({ library, listing }: DolbyVisionListingViewProps) => {
  const counts = new Map(listing.shows.map(({ entry, episodes }) => [entry.show.id, episodes]))
  return (
    <>
      <DolbyVisionNote />
      {listing.shows.length > 0 && (
        <ShowGrid
          shows={listing.shows.map(({ entry }) => entry)}
          note={(entry) =>
            LIBRARY_COPY.dolbyVisionEpisodes({
              count: counts.get(entry.show.id) ?? 0,
              total: entry.episodes,
            })
          }
        />
      )}
      {listing.files.length > 0 && <EntryGrid library={library} entries={listing.files} />}
    </>
  )
}

// Whether the listing holds no show and no file.
const isEmptyListing = (listing: DolbyVisionListing): boolean =>
  listing.shows.length + listing.files.length === 0

/**
 * What in the library is Dolby Vision: profile 5, which a browser plays
 * purple and green, and profile 7, a 4K Blu-ray's. Its shows, with how many
 * of their episodes are, and its other such files, each wearing its DV5 or
 * DV7 chip.
 */
export const DolbyVisionSection = ({ library, frame }: SectionProps) => {
  const query = useQuery(dolbyVisionQuery(library.id))
  return frame({
    tools: <SelectTools />,
    children: (
      <SectionQuery
        query={query}
        shape={<MediaGridSkeleton picture={libraryCardPicture(library)} />}
        isEmpty={isEmptyListing}
        empty={LIBRARY_COPY.dolbyVisionEmpty(library.name)}
      >
        {(listing) => <DolbyVisionListingView library={library} listing={listing} />}
      </SectionQuery>
    ),
  })
}
