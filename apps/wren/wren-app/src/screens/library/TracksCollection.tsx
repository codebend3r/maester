import { plural } from '@raven/core'
import { COUNTS_COPY, LIBRARY_PAGE_COPY } from '@raven/wren'
import { FlatList, View } from 'react-native'

import { PlayButtons } from '@/components/PlayButtons'
import { SongTrackRow } from '@/components/SongTrackRow'
import { useCovers, useFinishedTracks, useInProgressTracks, useListPlays } from '@raven/wren-native'
import { CollectionHeader } from '@/screens/library/CollectionHeader'
import type { CollectionPageProps } from '@/screens/library/CollectionPage'
import { LIST_SHAPES } from '@/components/ListSkeleton'
import { ListNotice } from '@/screens/library/ListNotice'
import { usePageInsets } from '@/shell/useShell'
import { type WrenTheme, themedStyles } from '@/theme/wrenTheme'
import { SPACE } from '@/theme/wrenTokens'

const useStyles = themedStyles(({ colors }: WrenTheme) => ({
  ground: { backgroundColor: colors.bg, flex: 1 },
  header: { paddingBottom: SPACE.s1 },
  actions: { flexDirection: 'row', gap: SPACE.s3 },
}))

type TracksPageProps = CollectionPageProps &
  // The songs, read a page at a time, with how many the list holds and every one as a play needs them.
  ReturnType<typeof useInProgressTracks> & {
    title: string
    // What the page says when it lists none.
    empty: string
  }

/**
 * A category of songs: its title and count, Play and Shuffle, then a row for each song, which
 * plays the list from there. Rows are read a page at a time as the list nears its end; a play
 * reads the whole list first.
 */
function TracksPage({
  session,
  onBack,
  title,
  empty,
  tracks,
  listing,
  count,
  nextPage,
  tracksOf,
}: TracksPageProps) {
  const styles = useStyles()
  const insets = usePageInsets()
  const { trackCoverOf } = useCovers(session)
  const { play, playFrom } = useListPlays(tracksOf)
  const isCounted = listing.isRead && count > 0
  return (
    <FlatList
      ListEmptyComponent={<ListNotice empty={empty} listing={listing} shape={LIST_SHAPES.rows} />}
      ListHeaderComponent={
        <CollectionHeader
          count={isCounted ? plural({ n: count, ...COUNTS_COPY.songs }) : null}
          onBack={onBack}
          title={title}
        >
          {tracks.length > 0 && (
            <View style={styles.actions}>
              <PlayButtons onPlay={play(false)} onShuffle={play(true)} />
            </View>
          )}
        </CollectionHeader>
      }
      ListHeaderComponentStyle={styles.header}
      contentContainerStyle={insets}
      data={tracks}
      keyExtractor={(track) => String(track.id)}
      onEndReached={nextPage}
      renderItem={({ item }) => (
        <SongTrackRow cover={trackCoverOf(item)} onPress={playFrom(item.id)} track={item} />
      )}
      style={styles.ground}
    />
  )
}

// In progress: the songs this device left partway through, in the music library worn.
export function InProgressCollection({ session, onBack }: CollectionPageProps) {
  const songs = useInProgressTracks(session)
  return (
    <TracksPage
      {...songs}
      empty={LIBRARY_PAGE_COPY.noInProgress}
      onBack={onBack}
      session={session}
      title={LIBRARY_PAGE_COPY.inProgress}
    />
  )
}

// Recently finished: the songs this device played to their end most recently, in the music library worn.
export function FinishedCollection({ session, onBack }: CollectionPageProps) {
  const songs = useFinishedTracks(session)
  return (
    <TracksPage
      {...songs}
      empty={LIBRARY_PAGE_COPY.noFinished}
      onBack={onBack}
      session={session}
      title={LIBRARY_PAGE_COPY.finished}
    />
  )
}
