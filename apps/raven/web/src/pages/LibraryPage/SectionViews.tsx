import type { ComponentType } from 'react'
import { PlaylistsSection } from '@/components/PlaylistsSection/PlaylistsSection'
import { LIBRARY_SECTIONS, type LibrarySection } from '@/pages/LibraryPage/librarySections'
import {
  AlbumsSection,
  ArtistsSection,
  UnmatchedAlbumsSection,
} from '@/pages/LibraryPage/MusicSections'
import { AllSection } from '@/pages/LibraryPage/sections/AllSection'
import { DolbyVisionSection } from '@/pages/LibraryPage/sections/DolbyVisionSection'
import { DownloadsSection } from '@/pages/LibraryPage/sections/DownloadsSection'
import { DuplicatesSection } from '@/pages/LibraryPage/sections/DuplicatesSection'
import { FavouritesSection } from '@/pages/LibraryPage/sections/FavouritesSection'
import { FinishedSection } from '@/pages/LibraryPage/sections/FinishedSection'
import { InProgressSection } from '@/pages/LibraryPage/sections/InProgressSection'
import { NotMatchedSection } from '@/pages/LibraryPage/sections/NotMatchedSection'
import { SagasSection } from '@/pages/LibraryPage/sections/SagasSection'
import { StudiosSection } from '@/pages/LibraryPage/sections/StudiosSection'
import type { SectionProps } from '@/pages/LibraryPage/sections/sectionParts'

// A music library's playlists, which bring nothing to the page around them.
const LibraryPlaylists = ({ frame }: SectionProps) => frame({ children: <PlaylistsSection /> })

// Each tab's content.
const SECTION_VIEWS = {
  [LIBRARY_SECTIONS.all]: AllSection,
  [LIBRARY_SECTIONS.albums]: AlbumsSection,
  [LIBRARY_SECTIONS.artists]: ArtistsSection,
  [LIBRARY_SECTIONS.playlists]: LibraryPlaylists,
  [LIBRARY_SECTIONS.unmatchedAlbums]: UnmatchedAlbumsSection,
  [LIBRARY_SECTIONS.inProgress]: InProgressSection,
  [LIBRARY_SECTIONS.favourites]: FavouritesSection,
  [LIBRARY_SECTIONS.downloads]: DownloadsSection,
  [LIBRARY_SECTIONS.sagas]: SagasSection,
  [LIBRARY_SECTIONS.studios]: StudiosSection,
  [LIBRARY_SECTIONS.notMatched]: NotMatchedSection,
  [LIBRARY_SECTIONS.duplicates]: DuplicatesSection,
  [LIBRARY_SECTIONS.dolbyVision]: DolbyVisionSection,
  [LIBRARY_SECTIONS.finished]: FinishedSection,
} as const satisfies Record<LibrarySection, ComponentType<SectionProps>>

type SectionViewProps = SectionProps & { section: LibrarySection }

// The open tab, drawn into the page's frame.
export const SectionView = ({ library, section, frame }: SectionViewProps) => {
  const View = SECTION_VIEWS[section]
  return <View library={library} frame={frame} />
}
