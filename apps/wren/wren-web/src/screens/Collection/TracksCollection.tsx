import { plural } from '@raven/core'
import { COUNTS_COPY, LIBRARY_PAGE_COPY } from '@raven/wren'
import { ListNotice } from '@/components/ListNotice/ListNotice'
import { LIST_SHAPES } from '@/components/ListSkeleton/ListSkeleton'
import { CollectionHeader } from '@/screens/Collection/CollectionHeader'
import { TrackActions, TrackList } from '@/screens/Collection/TrackList'
import { ListEnd } from '@/ui/ListEnd/ListEnd'
import { Page } from '@/shell/Page/Page'
import collectionStyles from '@/screens/Collection/Collection.module.scss'
import { useFinishedTracks, useInProgressTracks } from '@raven/wren-data'
import { wrenClient } from '@/lib/wrenClient'

type TracksPageProps = ReturnType<typeof useInProgressTracks> & {
  title: string
  // What the page says when it lists none.
  empty: string
}

/**
 * A category of songs: its title and count, Play and Shuffle, then a row for each song, which
 * plays the list from there, read a page at a time as the list's end nears.
 */
function TracksPage({ title, empty, tracks, listing, count, nextPage, tracksOf }: TracksPageProps) {
  const isCounted = listing.isRead && count > 0
  return (
    <Page className={collectionStyles.songs}>
      <CollectionHeader
        count={isCounted ? plural({ n: count, ...COUNTS_COPY.songs }) : null}
        title={title}
      >
        {tracks.length > 0 && <TrackActions tracksOf={tracksOf} />}
      </CollectionHeader>
      {tracks.length === 0 && (
        <ListNotice empty={empty} listing={listing} shape={LIST_SHAPES.rows} />
      )}
      <TrackList tracks={tracks} tracksOf={tracksOf} />
      <ListEnd count={tracks.length} onEndReached={nextPage} />
    </Page>
  )
}

// In progress: the songs this device left partway through, in the music library worn.
export function InProgressCollection() {
  const songs = useInProgressTracks(wrenClient)
  return (
    <TracksPage
      {...songs}
      empty={LIBRARY_PAGE_COPY.noInProgress}
      title={LIBRARY_PAGE_COPY.inProgress}
    />
  )
}

// Recently finished: the songs this device played to their end most recently, in the music library worn.
export function FinishedCollection() {
  const songs = useFinishedTracks(wrenClient)
  return (
    <TracksPage
      {...songs}
      empty={LIBRARY_PAGE_COPY.noFinished}
      title={LIBRARY_PAGE_COPY.finished}
    />
  )
}
