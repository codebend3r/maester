import type { Track } from '@raven/core'
import type { ListState } from '@raven/wren'
import type { ReactNode } from 'react'
import { FlatList } from 'react-native'

import { ListNotice } from '@/components/ListNotice'
import { ListFrame } from '@/ui/ListFrame'
import { usePageStyles } from '@/ui/pageStyles'
import { SPACE } from '@/theme/tvTokens'
import { themedStyles } from '@/theme/wrenTheme'
import { useCovers, useListPlays } from '@raven/wren-native'
import type { CollectionPageProps } from '@/screens/library/CollectionPage'
import { SongTrackRow } from '@/components/SongTrackRow'

type TracksPageProps = CollectionPageProps & {
  // What stands over the songs: the page's header.
  header: ReactNode
  // What the page says when it lists none; null where its header says it instead.
  empty: string | null
  // The songs read so far, the rows drawn.
  tracks: readonly Track[]
  // Every song of the list, read as a row plays them: the rows themselves for a list read whole.
  tracksOf: () => Promise<readonly Track[]>
  listing: ListState
  // Asks for the next page as the list nears its end; none for a list read whole.
  onEndReached?: () => void
}

const useStyles = themedStyles(() => ({ content: { gap: SPACE.s4, padding: SPACE.gutter } }))

// A page of songs under its header, each row playing the whole list from there.
export function TracksPage({
  session,
  header,
  empty,
  tracks,
  tracksOf,
  listing,
  onEndReached,
}: TracksPageProps) {
  const styles = useStyles()
  const page = usePageStyles()
  const { trackCoverOf } = useCovers(session)
  const { playFrom } = useListPlays(tracksOf)
  return (
    <ListFrame style={page.ground}>
      {(fill) => (
        <FlatList
          ListEmptyComponent={
            <>{empty !== null && <ListNotice empty={empty} listing={listing} />}</>
          }
          ListHeaderComponent={<>{header}</>}
          contentContainerStyle={styles.content}
          data={tracks}
          keyExtractor={(track, index) => `${track.id}:${index}`}
          onEndReached={onEndReached}
          renderItem={({ item }) => (
            <SongTrackRow cover={trackCoverOf(item)} onPress={playFrom(item.id)} track={item} />
          )}
          style={fill}
        />
      )}
    </ListFrame>
  )
}
