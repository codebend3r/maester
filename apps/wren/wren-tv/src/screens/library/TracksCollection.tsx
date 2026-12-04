import { plural } from '@raven/core'
import { COUNTS_COPY, LIBRARY_PAGE_COPY } from '@raven/wren'

import { useFinishedTracks, useInProgressTracks } from '@raven/wren-native'
import { CollectionHeader } from '@/screens/library/CollectionHeader'
import type { CollectionPageProps } from '@/screens/library/CollectionPage'
import { PlayButtons } from '@/components/PlayButtons'
import { TracksPage } from '@/screens/library/TracksPage'

type SongsListProps = CollectionPageProps &
  // The songs, read a page at a time, with how many the list holds and every one as a play needs them.
  ReturnType<typeof useInProgressTracks> & {
    title: string
    empty: string
  }

// A category of songs: its title and count, Play and Shuffle, then a row for each song, read a page at a time.
function SongsList({
  session,
  title,
  empty,
  tracks,
  listing,
  count,
  nextPage,
  tracksOf,
}: SongsListProps) {
  const isCounted = listing.isRead && count > 0
  return (
    <TracksPage
      empty={empty}
      header={
        <CollectionHeader
          count={isCounted ? plural({ n: count, ...COUNTS_COPY.songs }) : null}
          title={title}
        >
          {tracks.length > 0 && <PlayButtons tracksOf={tracksOf} />}
        </CollectionHeader>
      }
      listing={listing}
      onEndReached={nextPage}
      session={session}
      tracks={tracks}
      tracksOf={tracksOf}
    />
  )
}

// In progress: the songs this device left partway through, in the music library worn.
export function InProgressCollection({ session }: CollectionPageProps) {
  const songs = useInProgressTracks(session)
  return (
    <SongsList
      {...songs}
      empty={LIBRARY_PAGE_COPY.noInProgress}
      session={session}
      title={LIBRARY_PAGE_COPY.inProgress}
    />
  )
}

// Recently finished: the songs this device played to their end most recently, in the music library worn.
export function FinishedCollection({ session }: CollectionPageProps) {
  const songs = useFinishedTracks(session)
  return (
    <SongsList
      {...songs}
      empty={LIBRARY_PAGE_COPY.noFinished}
      session={session}
      title={LIBRARY_PAGE_COPY.finished}
    />
  )
}
