import {
  HOME_SHELF_TYPES,
  type HomeShelf,
  isMusicLibrary,
  type Library,
  type PosterEntry,
  REQUESTS_COPY,
  STREAMING_COPY,
} from '@raven/core'
import { type ComponentType, createElement } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'

import { useAccountSession } from '@/account/session'
import { ActionButton } from '@/components/ActionButton'
import { QueryBody } from '@/components/QueryBody'
import { Message } from '@/components/StatusViews'
import { PosterCard } from '@/components/PosterCard'
import { Shelf } from '@/components/Shelf'
import { StreamingPill } from '@/components/StreamingPill'
import { VEGA_COPY } from '@/copy'
import { useNavigation } from '@/navigation/navigation'
import { ACCOUNT_SCREEN, REQUESTS_SCREEN, SCREEN_KINDS, STREAMS_SCREEN } from '@/navigation/screens'
import { useHome, useIsOwner, useLibraries, usePeopleStreaming } from '@/queries/queries'
import { posterOf, screenForMedia } from '@/screens/cards'
import type { Api } from '@/server/server'
import { SPACE } from '@/theme/tokens'

type ShelvesByType = { [S in HomeShelf as S['type']]: S }

type ShelfType = keyof ShelvesByType

type ShelfViewProps<T extends ShelfType> = {
  shelf: ShelvesByType[T]
  title: string
  isFirst: boolean
}

const MediaShelf = ({ shelf, title, isFirst }: ShelfViewProps<typeof HOME_SHELF_TYPES.media>) => {
  const open = useNavigation((state) => state.open)
  return (
    <Shelf title={title}>
      {shelf.media.map((media, index) => (
        <PosterCard
          key={media.id}
          title={media.item?.title ?? media.title}
          poster={posterOf(media.item)}
          onPress={() => open(screenForMedia(media))}
          hasTVPreferredFocus={isFirst && index === 0}
        />
      ))}
    </Shelf>
  )
}

const ShowShelf = ({ shelf, title, isFirst }: ShelfViewProps<typeof HOME_SHELF_TYPES.shows>) => {
  const open = useNavigation((state) => state.open)
  return (
    <Shelf title={title}>
      {shelf.shows.map(({ show }, index) => (
        <PosterCard
          key={show.id}
          title={show.title}
          poster={posterOf(show)}
          onPress={() => open({ kind: SCREEN_KINDS.item, itemId: show.id })}
          hasTVPreferredFocus={isFirst && index === 0}
        />
      ))}
    </Shelf>
  )
}

type ShelfViews = { [T in ShelfType]: ComponentType<ShelfViewProps<T>> }

const SHELF_VIEWS = {
  [HOME_SHELF_TYPES.media]: MediaShelf,
  [HOME_SHELF_TYPES.shows]: ShowShelf,
} as const satisfies ShelfViews

type ShelfViewOfProps<T extends ShelfType> = { type: T; props: ShelfViewProps<T> }

const ShelfViewOf = <T extends ShelfType>({ type, props }: ShelfViewOfProps<T>) => {
  // createElement keeps the map's entry and its props tied to the one `type`, which JSX loses.
  const views: ShelfViews = SHELF_VIEWS
  return createElement(views[type], props)
}

type InProgressProps = { entries: readonly PosterEntry[] }

const InProgress = ({ entries }: InProgressProps) => {
  const open = useNavigation((state) => state.open)
  return (
    <Shelf title={VEGA_COPY.continueWatching}>
      {entries.map(({ media, poster }, index) => (
        <PosterCard
          key={media.id}
          title={poster?.show?.title ?? poster?.title ?? media.title}
          poster={posterOf(poster)}
          onPress={() => open({ kind: SCREEN_KINDS.player, media })}
          hasTVPreferredFocus={index === 0}
        />
      ))}
    </Shelf>
  )
}

type ShelfEntry = { shelf: HomeShelf; title: string }

// How many cards a shelf holds, so one with nothing in it is left out.
const cardCountOf = (shelf: HomeShelf): number =>
  shelf.type === HOME_SHELF_TYPES.media ? shelf.media.length : shelf.shows.length

/**
 * The shelves Home draws, each under its library's name: music waits for Vega's music pages,
 * so a music library's tracks never show as videos, and an empty shelf is left out.
 */
type ShelvesOfProps = { shelves: readonly HomeShelf[]; libraries: readonly Library[] }

const shelvesOf = ({ shelves, libraries }: ShelvesOfProps): ShelfEntry[] =>
  shelves.flatMap((shelf) => {
    const library = libraries.find(({ id }) => id === shelf.libraryId)
    const isShown = library !== undefined && !isMusicLibrary(library) && cardCountOf(shelf) > 0
    return isShown ? [{ shelf, title: library.name }] : []
  })

type HomeAnswer = Awaited<ReturnType<Api['getHome']>>

type HomeShelvesProps = { home: HomeAnswer }

/**
 * The ways to Requests, for the owner Streams, and the signed-in account, above the shelves, as
 * every other Raven's menu has them: Vega has no menu yet. While people are streaming, Streams
 * counts them and the pill says so in the corner.
 */
const PlacesRow = () => {
  const open = useNavigation((state) => state.open)
  const isOwner = useIsOwner()
  const people = usePeopleStreaming()
  const isSignedIn = useAccountSession((state) => state.session !== null)
  return (
    <View style={styles.top}>
      <View style={styles.places}>
        <ActionButton label={REQUESTS_COPY.title} onPress={() => open(REQUESTS_SCREEN)} />
        {isOwner && (
          <ActionButton
            label={STREAMING_COPY.title}
            accessibilityLabel={
              people > 0 ? STREAMING_COPY.openStreams(people) : STREAMING_COPY.title
            }
            count={people}
            onPress={() => open(STREAMS_SCREEN)}
          />
        )}
        {isSignedIn && (
          <ActionButton label={VEGA_COPY.account.title} onPress={() => open(ACCOUNT_SCREEN)} />
        )}
      </View>
      {people > 0 && <StreamingPill people={people} />}
    </View>
  )
}

const HomeShelves = ({ home }: HomeShelvesProps) => {
  const libraries = useLibraries().data ?? []
  const { inProgress } = home
  const shelves = shelvesOf({ shelves: home.shelves, libraries })
  const hasInProgress = inProgress.length > 0
  return (
    <ScrollView contentContainerStyle={styles.shelves}>
      <PlacesRow />
      {hasInProgress && <InProgress entries={inProgress} />}
      {shelves.length === 0 && !hasInProgress && <Message message={VEGA_COPY.empty} />}
      {shelves.map(({ shelf, title }, index) => (
        <ShelfViewOf
          key={shelf.libraryId}
          type={shelf.type}
          props={{ shelf, title, isFirst: index === 0 && !hasInProgress }}
        />
      ))}
    </ScrollView>
  )
}

// Home: what is in progress, then each library's shelf, as the server orders them.
export const HomeScreen = () => {
  const home = useHome()
  return (
    <QueryBody query={home}>
      {home.data !== undefined && <HomeShelves home={home.data} />}
    </QueryBody>
  )
}

const styles = StyleSheet.create({
  shelves: { gap: SPACE.large, paddingVertical: SPACE.edge },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACE.edge,
  },
  places: { flexDirection: 'row', gap: SPACE.medium },
})
