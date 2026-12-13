import {
  ITEM_TYPES,
  LIBRARY_VIEWS,
  type LibraryView,
  type LibrarySettings,
  type MediaItem,
  type ShowEntry,
  listsShows,
  matchTypeFor,
} from '@raven/core'
import { CoverGridSkeleton, MediaCovers, ShowCovers } from '@/components/CoverGrid/CoverGrid'
import { MediaGrid, MediaGridSkeleton } from '@/components/MediaGrid/MediaGrid'
import { MediaGroups } from '@/components/MediaGroups/MediaGroups'
import { MediaList } from '@/components/MediaList/MediaList'
import { MediaTiles, MediaTilesSkeleton } from '@/components/MediaTiles/MediaTiles'
import { ShowGrid, ShowGridSkeleton } from '@/components/ShowCard/ShowCard'
import { ShowList, ShowTiles } from '@/components/ShowCard/ShowViews'
import { Loading } from '@/components/Skeleton/Skeleton'
import type { ComponentType } from 'react'
import { SeasonGrid } from '@/components/SeasonGrid/SeasonGrid'
import { SHOW_LEVELS, type ShowLevel } from '@/lib/showLevels'
import type { Listing } from '@/pages/LibraryPage/libraryShape'
import { LIBRARY_COPY } from '@/pages/LibraryPage/copy'
import { cardPictureOf, type CardPicture } from '@/lib/cardPictures'
import { type Slotted, readEntries } from '@/lib/listingSlots'
import { useWornScores } from '@/stores/scoreRings'

// What sorting a list by one of its columns reads first: the rest of the listing, so every row sorts.
type SortAll = { onSortAll: () => void }

type ShowsViewProps = SortAll & { settings: LibrarySettings; shows: readonly Slotted<ShowEntry>[] }

type ShowGridViewProps = ShowsViewProps

const ShowGridView = ({ settings, shows }: ShowGridViewProps) => (
  <ShowGrid shows={shows} sort={settings.sort} />
)

// A TV library's shows for each view setting; the grouped view is the grid, as shows are never grouped.
const SHOWS_VIEWS = {
  [LIBRARY_VIEWS.list]: ({ shows, onSortAll }: ShowsViewProps) => (
    <ShowList shows={shows} onSortAll={onSortAll} />
  ),
  [LIBRARY_VIEWS.covers]: ({ shows }: ShowsViewProps) => <ShowCovers shows={shows} />,
  [LIBRARY_VIEWS.tiles]: ({ settings, shows }: ShowsViewProps) => (
    <ShowTiles shows={shows} sort={settings.sort} />
  ),
  [LIBRARY_VIEWS.grid]: ShowGridView,
  [LIBRARY_VIEWS.grouped]: ShowGridView,
} as const satisfies Record<LibraryView, ComponentType<ShowsViewProps>>

// A TV library's shows laid out the way its view setting says.
const ShowsView = (props: ShowsViewProps) => {
  const View = SHOWS_VIEWS[props.settings.view]
  return <View {...props} />
}

// A Movies library lays its videos out as posters; any other, as frame grabs.
const isMovieLibrary = (settings: LibrarySettings): boolean =>
  matchTypeFor(settings.kind) === ITEM_TYPES.movie

type MediaViewProps = SortAll & {
  settings: LibrarySettings
  items: readonly Slotted<MediaItem>[]
}

// A Movies library's cards wear posters; any other's, frame grabs.
const movieCardPicture = (settings: LibrarySettings): CardPicture =>
  cardPictureOf({ hasPosters: isMovieLibrary(settings) })

// The library's videos for each view setting, a Movies library's as posters.
const MEDIA_VIEWS = {
  [LIBRARY_VIEWS.list]: ({ settings, items, onSortAll }: MediaViewProps) => (
    <MediaList
      items={items}
      movies={isMovieLibrary(settings)}
      matchType={matchTypeFor(settings.kind)}
      onSortAll={onSortAll}
    />
  ),
  [LIBRARY_VIEWS.covers]: ({ settings, items }: MediaViewProps) => (
    <MediaCovers items={items} picture={movieCardPicture(settings)} />
  ),
  [LIBRARY_VIEWS.tiles]: ({ settings, items }: MediaViewProps) => (
    <MediaTiles
      items={items}
      posters={isMovieLibrary(settings)}
      matchType={matchTypeFor(settings.kind)}
      sort={settings.sort}
    />
  ),
  // A grouped view's listing is read whole, to build its groups.
  [LIBRARY_VIEWS.grouped]: ({ settings, items }: MediaViewProps) => (
    <MediaGroups
      items={readEntries(items)}
      by={settings.groupBy}
      picture={movieCardPicture(settings)}
      matchType={matchTypeFor(settings.kind)}
      sort={settings.sort}
    />
  ),
  [LIBRARY_VIEWS.grid]: ({ settings, items }: MediaViewProps) => (
    <MediaGrid
      items={items}
      picture={movieCardPicture(settings)}
      matchType={matchTypeFor(settings.kind)}
      sort={settings.sort}
    />
  ),
} as const satisfies Record<LibraryView, ComponentType<MediaViewProps>>

/**
 * The library's videos laid out the way its view setting says, each card or
 * tile showing the value the listing is sorted by. The settings are coherent
 * with the library's type, so a TV library's leftover files are never grouped.
 */
const MediaView = (props: MediaViewProps) => {
  const View = MEDIA_VIEWS[props.settings.view]
  return <View {...props} />
}

type LibraryListingProps = Listing &
  SortAll & {
    settings: LibrarySettings
    // What a TV library lists; any other lists its files.
    level: ShowLevel
  }

const LISTING_LAYOUTS = {
  files: 'files',
  shows: 'shows',
  seasons: 'seasons',
} as const

type ListingLayout = (typeof LISTING_LAYOUTS)[keyof typeof LISTING_LAYOUTS]

const LISTING_VIEWS = {
  [LISTING_LAYOUTS.files]: ({ settings, files, onSortAll }: LibraryListingProps) => (
    <MediaView settings={settings} items={files} onSortAll={onSortAll} />
  ),
  [LISTING_LAYOUTS.shows]: ({ settings, shows, onSortAll }: LibraryListingProps) => (
    <ShowsView settings={settings} shows={shows} onSortAll={onSortAll} />
  ),
  [LISTING_LAYOUTS.seasons]: ({ seasons }: LibraryListingProps) => <SeasonGrid seasons={seasons} />,
} as const satisfies Record<ListingLayout, ComponentType<LibraryListingProps>>

type ListingLayoutOfProps = Pick<LibraryListingProps, 'settings' | 'level'>

// How each of a TV library's levels lays its listing out.
const LEVEL_LAYOUTS = {
  [SHOW_LEVELS.shows]: LISTING_LAYOUTS.shows,
  [SHOW_LEVELS.seasons]: LISTING_LAYOUTS.seasons,
  [SHOW_LEVELS.episodes]: LISTING_LAYOUTS.files,
} as const satisfies Record<ShowLevel, ListingLayout>

// Files alone outside a TV library; a TV library's as its level lays it out.
const listingLayoutOf = ({ settings, level }: ListingLayoutOfProps): ListingLayout =>
  listsShows(settings.kind) ? LEVEL_LAYOUTS[level] : LISTING_LAYOUTS.files

/**
 * A library's listing laid out: its files, or a TV library's shows, its
 * seasons, or its episodes. Sorted by rating, its posters wear their scores.
 * The files no show was found for are the Not matched tab's alone.
 */
export const LibraryListing = (props: LibraryListingProps) => {
  useWornScores(props.settings)
  const View = LISTING_VIEWS[listingLayoutOf(props)]
  return <View {...props} />
}

type ListingBonesProps = { settings: LibrarySettings }

const GRID_BONES = { shows: 'shows', media: 'media' } as const

type GridBonesKey = (typeof GRID_BONES)[keyof typeof GRID_BONES]

const GRID_BONES_VIEWS = {
  [GRID_BONES.shows]: () => <ShowGridSkeleton />,
  [GRID_BONES.media]: ({ settings }: ListingBonesProps) => (
    <MediaGridSkeleton picture={movieCardPicture(settings)} />
  ),
} as const satisfies Record<GridBonesKey, ComponentType<ListingBonesProps>>

type GridBonesProps = ListingBonesProps

// Wide show cards for a TV library, else cards.
const GridBones = ({ settings }: GridBonesProps) => {
  const View = GRID_BONES_VIEWS[listsShows(settings.kind) ? GRID_BONES.shows : GRID_BONES.media]
  return <View settings={settings} />
}

// Stand-ins shaped as each view lays the listing out: covers, rows, or cards.
const LISTING_BONES = {
  [LIBRARY_VIEWS.covers]: ({ settings }: ListingBonesProps) => (
    <CoverGridSkeleton
      picture={cardPictureOf({ hasPosters: matchTypeFor(settings.kind) != null })}
    />
  ),
  [LIBRARY_VIEWS.list]: () => <MediaTilesSkeleton />,
  [LIBRARY_VIEWS.tiles]: () => <MediaTilesSkeleton />,
  [LIBRARY_VIEWS.grid]: GridBones,
  [LIBRARY_VIEWS.grouped]: GridBones,
} as const satisfies Record<LibraryView, ComponentType<ListingBonesProps>>

// Stand-ins shaped as the listing will be.
const ListingBones = ({ settings }: ListingBonesProps) => {
  const View = LISTING_BONES[settings.view]
  return <View settings={settings} />
}

type LibraryListingSkeletonProps = { settings: LibrarySettings }

/**
 * The listing while it is on its way, laid out as its view lays it out:
 * bare covers, rows for a list or tiles, wide cards for a TV library's
 * shows, else cards, posters for a Movies library's films.
 */
export const LibraryListingSkeleton = ({ settings }: LibraryListingSkeletonProps) => (
  <Loading
    label={LIBRARY_COPY.gathering(
      listsShows(settings.kind) ? LIBRARY_COPY.shows : LIBRARY_COPY.videos,
    )}
  >
    <ListingBones settings={settings} />
  </Loading>
)
