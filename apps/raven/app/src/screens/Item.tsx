import {
  ITEM_TYPES,
  type ItemDetails,
  type MediaItem,
  SHOW_SESSION,
  shuffleSessionOf,
  episodeCode,
  episodesOf,
  firstEpisodeIn,
  firstSeasonIn,
  heldLibrary,
  isString,
  formatDuration,
  libraryFiles,
  nextEpisodeIn,
  routeIdOf,
  routeState,
  seasonsOf,
} from '@raven/core'
import { KeyedView, type ViewOf, type ViewsOf } from '@raven/ui/headless'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useLocalSearchParams, useRouter } from 'expo-router'
import type { ComponentType } from 'react'

import { seasonTargetOf, showTargetOf, videoTargetOf } from '@/downloads/downloadTargets'
import { useOwnerId } from '@/account/useOwnerId'
import { useDownloadButton } from '@/downloads/useDownloadButton'
import { DEVICE_PLATFORM } from '@/platform/devicePlatform'
import { playablePage, seasonPage, showPage } from '@/queries/itemPage'
import { useServerWarmUp, warmTargetOf } from '@/player/useServerWarmUp'
import { type AppQueries, useAppQueries } from '@/queries/useAppQueries'
import { useItemMarks, useItemRating, useVideoMarks } from '@/queries/useMarks'
import { usePictures } from '@/queries/usePictures'
import { useDownloadLibrary } from '@/queries/useDownloadLibrary'
import { useTitleStudio } from '@/queries/useTitleStudio'
import { useVideoLinks } from '@/queries/useVideoLinks'
import { ItemLayout, ItemNotice } from '@/layouts'
import type { ItemNoticeProps } from '@/layouts/itemKit'
import { useGoBack } from '@/layouts/useGoBack'
import { APP_ROUTE_PARAMS, ROUTE_TARGETS, type RouteTarget, hrefOf } from '@/routes'
import {
  downloadOf,
  editImagesOf,
  fromStartOf,
  ItemContext,
  linkActionOf,
  nextOf,
  playAllOf,
  playNextActionsOf,
  playOf,
  shuffleOf,
  studioActionOf,
} from '@/screens/itemActions'
import { groupMarksOf, videoMarksOf } from '@/screens/itemMarks'
import { ITEM_COPY } from '@/screens/copy'
import { type RouteViewProps, routeViewOf, routeViewsOf } from '@/screens/routeView'

type PlayableItemProps = {
  kind: typeof ITEM_TYPES.movie | typeof ITEM_TYPES.episode
  details: ItemDetails
  versions: MediaItem[]
  primary: MediaItem
  session: AppQueries
  context: ItemContext
}

/**
 * A movie or an episode once the library's files it shows are known: Play, or Resume where it
 * stopped, an episode's Next once the server names one, its marks in the status panel (the
 * rating, Watched and Favourite, each shown before the server answers), and last the links: an
 * episode's up to its show and season, a movie's to its saga and its studio.
 */
const PlayableItem = ({
  kind,
  details,
  versions,
  primary,
  session,
  context,
}: PlayableItemProps) => {
  const { queries } = session
  const isEpisode = kind === ITEM_TYPES.episode
  const marks = useVideoMarks({ session, media: primary })
  const rating = useItemRating({ session, details })
  const libraries = useQuery(queries.librariesQuery)
  const tracks = useQuery(queries.tracksQuery(primary.id))
  // The ways up read an episode's show, which the page sits under too, and a movie's sagas.
  const { links, show, isShowPending } = useVideoLinks({ session, media: primary, details })
  // An episode's studio is its show's, whose page has it.
  const { studio, alsoFrom } = useTitleStudio({
    session,
    details: isEpisode ? null : details,
    behind: context.behind,
    headersFor: context.headersFor,
  })
  // Only an episode has a next; a film asks nothing.
  const next = useQuery({
    ...queries.nextInSessionQuery({ id: primary.id, session: SHOW_SESSION }),
    enabled: isEpisode,
  })
  const nextFile = next.data ?? null
  const library = useDownloadLibrary({ session, libraryId: primary.libraryId })
  const download = useDownloadButton({
    serverId: session.server.id,
    library,
    target: videoTargetOf({
      api: session.api,
      platform: DEVICE_PLATFORM,
      media: primary,
      details,
      show,
    }),
  })
  const page = playablePage({
    kind,
    details,
    versions,
    everyFile: details.versions,
    libraryNames: new Map((libraries.data ?? []).map(({ id, name }) => [id, name])),
    primary,
    show,
    isShowPending,
    tracks: tracks.data,
    alsoFrom,
    api: session.api,
    headersFor: context.headersFor,
  })
  // Play alone is its icon; Resume shows the spot.
  const resume =
    primary.position > 0 ? ITEM_COPY.resumeFrom({ at: formatDuration(primary.position) }) : null
  useServerWarmUp({ session, target: warmTargetOf(primary) })
  const ownerId = useOwnerId(session)
  const actions = [
    playOf({ media: primary, label: resume ?? ITEM_COPY.play, text: resume, context }),
    ...fromStartOf({ media: primary, context }),
    ...(nextFile === null ? [] : [nextOf({ media: nextFile, context })]),
    ...downloadOf(download),
    // An episode's pictures are its show's and season's, so only a film offers Edit images.
    ...editImagesOf({
      itemId: details.id,
      ownerId: isEpisode ? null : ownerId,
      libraryId: primary.libraryId,
      fileId: primary.card === null ? null : primary.id,
      context,
    }),
  ]
  return (
    <ItemLayout
      actions={actions}
      rating={rating}
      marks={videoMarksOf({ marks, media: primary })}
      links={[
        ...studioActionOf({ studio, api: session.api, context }),
        ...links.map((link) => linkActionOf({ link, context })),
      ]}
      isPlayPending={false}
      onBack={context.onBack}
      onOpen={context.onOpen}
      page={page}
    />
  )
}

type UseShowShuffleProps = { showId: number | null; session: AppQueries; context: ItemContext }

/**
 * What Shuffle does for show `showId`: the server deals its episodes, and the first not yet
 * watched (else the first dealt) plays in the show's shuffle session, where the server draws
 * every next one. Null without a show to shuffle.
 */
const useShowShuffle = ({ showId, session, context }: UseShowShuffleProps): (() => void) | null => {
  const deal = useMutation({
    mutationFn: (id: number) => session.api.shuffleEpisodes(id),
    onSuccess: (dealt, id) => {
      const first = dealt.find((media) => !media.watched) ?? dealt.at(0)
      if (first === undefined) return
      context.onOpen({
        kind: ROUTE_TARGETS.play,
        mediaId: first.id,
        at: 0,
        session: shuffleSessionOf(id),
      })
    },
  })
  return showId === null ? null : () => deal.mutate(showId)
}

type ShowItemProps = {
  details: ItemDetails
  // The library the page was opened in, which its downloads are filed under; null when the address named none.
  library: number | null
  session: AppQueries
  context: ItemContext
}

/**
 * A show: Play for the episode the server says comes next, once it says, Play all from its first
 * episode and Shuffle, its marks in the status panel (the rating, Watched over every episode,
 * Binging and Favourite), the way to its studio, then its seasons and more from that studio.
 */
const ShowItem = ({ details, library: libraryId, session, context }: ShowItemProps) => {
  // The library the show was opened from, which its Play and its seasons keep to.
  const held = heldLibrary({ details, named: libraryId })
  const next = useQuery(
    session.queries.nextEpisodeInLibraryQuery({ showId: details.id, libraryId: held }),
  )
  const marks = useItemMarks({ session, details })
  const rating = useItemRating({ session, details })
  const { studio, alsoFrom } = useTitleStudio({
    session,
    details,
    behind: context.behind,
    headersFor: context.headersFor,
  })
  const seasons = seasonsOf(details)
  // Read for the first episode a fully watched show starts again from.
  const first = useQuery(session.queries.itemQuery(firstSeasonIn(seasons)?.id ?? null))
  const firstFile =
    (first.data === undefined ? undefined : firstEpisodeIn(episodesOf(first.data)))?.primary ?? null
  const nextFile = next.data ?? null
  const nextItem = nextFile?.item ?? null
  const nextCode = nextItem === null ? null : episodeCode(nextItem)
  const onShuffle = useShowShuffle({ showId: details.id, session, context })
  const library = useDownloadLibrary({ session, libraryId })
  const download = useDownloadButton({
    serverId: session.server.id,
    library,
    target: showTargetOf({ api: session.api, platform: DEVICE_PLATFORM, show: details }),
  })
  useServerWarmUp({ session, target: warmTargetOf(nextFile) })
  const ownerId = useOwnerId(session)
  const actions = [
    ...playNextActionsOf({
      next: nextFile,
      code: nextCode,
      first: firstFile,
      state: marks.watched.state,
      context,
    }),
    ...playAllOf({ first: firstFile, context }),
    ...shuffleOf({ onShuffle }),
    ...downloadOf(download),
    ...editImagesOf({ itemId: details.id, ownerId, libraryId, fileId: null, context }),
  ]
  return (
    <ItemLayout
      actions={actions}
      rating={rating}
      marks={groupMarksOf({ marks, words: ITEM_COPY.showWatched })}
      links={studioActionOf({ studio, api: session.api, context })}
      isPlayPending={next.isPending}
      onBack={context.onBack}
      onOpen={context.onOpen}
      page={showPage({
        details,
        libraryId: held ?? nextFile?.libraryId ?? null,
        alsoFrom,
        api: session.api,
        headersFor: context.headersFor,
      })}
    />
  )
}

type SeasonItemProps = {
  details: ItemDetails
  // The library the page was opened in, which its downloads are filed under; null when the address named none.
  library: number | null
  session: AppQueries
  context: ItemContext
}

/**
 * A season: Play for its first episode not yet watched, Play all from its first episode on through
 * the show, Shuffle over the whole show, its marks in the status panel (the rating, Watched over
 * every episode in it and Favourite), then its episodes.
 */
const SeasonItem = ({ details, library: libraryId, session, context }: SeasonItemProps) => {
  // A season sits under its show's backdrop, and carries its show's content rating.
  const show = useQuery(session.queries.itemQuery(details.show?.id ?? null))
  const marks = useItemMarks({ session, details })
  const rating = useItemRating({ session, details })
  const episodes = episodesOf(details)
  const next = nextEpisodeIn(episodes)
  const nextFile = next?.primary ?? null
  const firstFile = firstEpisodeIn(episodes)?.primary ?? null
  // A season's Shuffle is its show's: every next is drawn from any season.
  const onShuffle = useShowShuffle({ showId: details.show?.id ?? null, session, context })
  const library = useDownloadLibrary({ session, libraryId })
  const download = useDownloadButton({
    serverId: session.server.id,
    library,
    target: seasonTargetOf({
      api: session.api,
      platform: DEVICE_PLATFORM,
      season: details,
      show: show.data ?? null,
    }),
  })
  useServerWarmUp({ session, target: warmTargetOf(nextFile) })
  const ownerId = useOwnerId(session)
  const actions = [
    ...playNextActionsOf({
      next: nextFile,
      code: next === undefined ? null : episodeCode(next),
      first: firstFile,
      state: marks.watched.state,
      context,
    }),
    ...playAllOf({ first: firstFile, context }),
    ...shuffleOf({ onShuffle }),
    ...downloadOf(download),
    // A season's poster, chosen as the web's season page chooses it: for the library its next episode is in.
    ...editImagesOf({
      itemId: details.id,
      ownerId,
      libraryId: libraryId ?? nextFile?.libraryId ?? firstFile?.libraryId ?? null,
      fileId: null,
      context,
    }),
  ]
  return (
    <ItemLayout
      actions={actions}
      rating={rating}
      marks={groupMarksOf({ marks, words: ITEM_COPY.seasonWatched })}
      links={[]}
      isPlayPending={false}
      onBack={context.onBack}
      onOpen={context.onOpen}
      page={seasonPage({
        season: details,
        show: show.data ?? null,
        libraryId:
          heldLibrary({ details, named: libraryId }) ??
          nextFile?.libraryId ??
          firstFile?.libraryId ??
          null,
        api: session.api,
        headersFor: context.headersFor,
      })}
    />
  )
}

type PlayableFilesProps = {
  kind: typeof ITEM_TYPES.movie | typeof ITEM_TYPES.episode
  details: ItemDetails
  library: number | null
  file: number | null
  session: AppQueries
  context: ItemContext
}

const PLAYABLE_VIEW_KEYS = { missing: 'missing', ready: 'ready' } as const

type PlayableViewProps = {
  [PLAYABLE_VIEW_KEYS.missing]: ItemNoticeProps
  [PLAYABLE_VIEW_KEYS.ready]: PlayableItemProps
}

const PLAYABLE_VIEWS = {
  [PLAYABLE_VIEW_KEYS.missing]: ItemNotice,
  [PLAYABLE_VIEW_KEYS.ready]: PlayableItem,
} as const satisfies ViewsOf<PlayableViewProps>

type PlayableViewOfProps = PlayableFilesProps

const playableViewOf = ({
  kind,
  details,
  library,
  file,
  session,
  context,
}: PlayableViewOfProps): ViewOf<PlayableViewProps> => {
  const shown = libraryFiles({ versions: details.versions, library, file })
  if (shown === null) {
    return {
      key: PLAYABLE_VIEW_KEYS.missing,
      props: { notice: ITEM_COPY.missing, onBack: context.onBack },
    }
  }
  return {
    key: PLAYABLE_VIEW_KEYS.ready,
    props: {
      context,
      session,
      details,
      kind,
      primary: shown.primary,
      versions: shown.versions,
    },
  }
}

/**
 * A movie's or an episode's files as one library shows them: the one the address names, else
 * the one holding the file Play would start, and within it the one card the address's file
 * sits on, as the web's pages keep to.
 */
const PlayableFiles = (props: PlayableFilesProps) => (
  <KeyedView<PlayableViewProps> view={playableViewOf(props)} views={PLAYABLE_VIEWS} />
)

type ItemOfProps = {
  details: ItemDetails
  library: number | null
  file: number | null
  session: AppQueries
  context: ItemContext
}

type MovieItemProps = ItemOfProps

const MovieItem = (props: MovieItemProps) => <PlayableFiles kind={ITEM_TYPES.movie} {...props} />

type EpisodeItemProps = ItemOfProps

const EpisodeItem = (props: EpisodeItemProps) => (
  <PlayableFiles kind={ITEM_TYPES.episode} {...props} />
)

const ITEM_VIEWS = {
  [ITEM_TYPES.movie]: MovieItem,
  [ITEM_TYPES.episode]: EpisodeItem,
  [ITEM_TYPES.show]: ShowItem,
  [ITEM_TYPES.season]: SeasonItem,
} as const satisfies Record<ItemDetails['type'], ComponentType<ItemOfProps>>

const ItemOf = (props: ItemOfProps) => {
  const View = ITEM_VIEWS[props.details.type]
  return <View {...props} />
}

type ServerItemProps = {
  session: AppQueries
  id: number | null
  library: number | null
  file: number | null
  // The studio whose page the item was opened from; null for anywhere else.
  behind: string | null
}

type ReadyItemProps = ItemOfProps

// A page once its item and pictures are known, drawn afresh for each item.
const ReadyItem = (props: ReadyItemProps) => <ItemOf key={props.details.id} {...props} />

const SERVER_ITEM_VIEWS = routeViewsOf(ReadyItem)

const ServerItem = ({ session, id, library, file, behind }: ServerItemProps) => {
  const router = useRouter()
  const onBack = useGoBack()
  const item = useQuery(session.queries.itemQuery(id))
  const pictures = usePictures(session)
  const onOpen = (target: RouteTarget) => router.push(hrefOf(target))
  const view = routeViewOf({
    page: routeState({ id, query: item }),
    pictures,
    copy: ITEM_COPY,
    onBack,
    ready: ({ data, pictures: shown }) => ({
      library,
      file,
      session,
      details: data,
      context: { headersFor: shown.headersFor, onOpen, onBack, behind },
    }),
  })
  return <KeyedView<RouteViewProps<ReadyItemProps>> view={view} views={SERVER_ITEM_VIEWS} />
}

/**
 * `/item/[id]`: a movie, show, season or episode, with its pictures, facts, summary and
 * people, Play or Resume, Favourite and Watched, and the way on to its versions, seasons or
 * episodes. `?library=` and `?file=` keep a movie's or an episode's page to one library's
 * files and one card, as the web's do, and `?studio=` leads it back to the studio it was opened from.
 */
export const Item = () => {
  const params = useLocalSearchParams()
  const id = routeIdOf(params[APP_ROUTE_PARAMS.id])
  const library = routeIdOf(params[APP_ROUTE_PARAMS.library])
  const file = routeIdOf(params[APP_ROUTE_PARAMS.file])
  const studio = params[APP_ROUTE_PARAMS.studio]
  const session = useAppQueries()
  return (
    session !== null && (
      <ServerItem
        key={session.server.id}
        behind={isString(studio) ? studio : null}
        file={file}
        id={id}
        library={library}
        session={session}
      />
    )
  )
}
