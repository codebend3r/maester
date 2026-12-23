import {
  type Studio as StudioRecord,
  type StudioTitles,
  isString,
  pickFromStudio,
  routeIdOf,
  routeState,
  sortStudios,
  studioNeighbours,
} from '@raven/core'
import { KeyedView } from '@raven/ui/headless'
import { useQuery } from '@tanstack/react-query'
import { useIsFocused, useLocalSearchParams, useNavigation, useRouter } from 'expo-router'
import { useCallback, useMemo, useState } from 'react'

import { LIBRARY_PAGES } from '@/libraryPages'
import { StudioLayout } from '@/layouts'
import { type PageNotice, loadingNotice, wordsNotice } from '@/layouts/loadingKit'
import type { StudioPlay } from '@/layouts/studioKit'
import { useGoBack } from '@/layouts/useGoBack'
import { useServerWarmUp, warmTargetOf } from '@/player/useServerWarmUp'
import type { Pictures } from '@/queries/cards'
import { type StudioPane, studioPaneOf } from '@/queries/studioCards'
import type { AppQueries } from '@/queries/useAppQueries'
import { usePictures } from '@/queries/usePictures'
import { APP_ROUTES, APP_ROUTE_PARAMS, ROUTE_TARGETS, hrefOf, studiosHrefOf } from '@/routes'
import { ServerScreen } from '@/screens/ServerScreen'
import { STUDIO_COPY } from '@/screens/copy'
import { type RouteViewProps, routeViewOf, routeViewsOf } from '@/screens/routeView'
import { studiosOnTop } from '@/screens/studioWays'
import { useStudioSort } from '@/stores/studioSort'

// The library a studio was opened from, whose titles alone its page shows; null for every library's.
type StudioScope = { libraryId: number | null }

type StudioWays = { goAll: () => void; close: () => void }

/**
 * The two ways off a studio's page, each to a page already open under it where there is one, so
 * Back never leads through the studios again. All studios goes to the wall, a library's own or
 * every library's; Close to the library itself, or to whatever the studios were opened from.
 */
const useStudioWays = ({ libraryId }: StudioScope): StudioWays => {
  const router = useRouter()
  const navigation = useNavigation()
  const close = () => {
    if (libraryId !== null) {
      router.dismissTo(
        hrefOf({
          kind: ROUTE_TARGETS.library,
          libraryId,
          query: '',
          page: LIBRARY_PAGES.library,
        }),
      )
      return
    }
    const count = studiosOnTop(navigation.getState()?.routes ?? [])
    if (count === null) {
      router.dismissTo(APP_ROUTES.home)
      return
    }
    router.dismiss(count)
  }
  return { goAll: () => router.dismissTo(studiosHrefOf({ libraryId })), close }
}

type DrawOfProps = { titles: StudioTitles | null }

// One of the titles, drawn at random, and the titles it was drawn from.
const drawOf = ({ titles }: DrawOfProps) => ({
  titles,
  media: titles === null ? null : pickFromStudio({ titles }),
})

type UseStudioPlayProps = { session: AppQueries; titles: StudioTitles | null }

/**
 * Play something: one of the studio's titles drawn at random as they are read, a movie or the
 * next episode of a show, and readied so the press plays at once; null where none can be played.
 * Each press draws another for the next, which is readied only once the player on top has gone.
 */
const useStudioPlay = ({ session, titles }: UseStudioPlayProps): StudioPlay | null => {
  const router = useRouter()
  const isInFront = useIsFocused()
  const [draw, setDraw] = useState(() => drawOf({ titles }))
  if (draw.titles !== titles) setDraw(drawOf({ titles }))
  const drawn = draw.titles === titles ? draw.media : null
  useServerWarmUp({ session, target: isInFront ? warmTargetOf(drawn) : null })
  if (titles !== null && drawn === null) return null
  return {
    isWaiting: drawn === null,
    onPress: () => {
      if (drawn === null) return
      router.push(hrefOf({ kind: ROUTE_TARGETS.play, mediaId: drawn.id, at: 0 }))
      setDraw(drawOf({ titles }))
    },
  }
}

type UsePaneAheadProps = StudioScope & {
  session: AppQueries
  pictures: Pictures
  studios: readonly StudioRecord[]
  // The studio one step away; null for the only one there is.
  studio: StudioRecord | null
  // Whether the page's own titles are in, so reading ahead holds nothing up.
  isAhead: boolean
}

// A studio either side of the page's, its titles read ahead, so a step to it shows it whole.
const usePaneAhead = ({
  session,
  libraryId,
  pictures,
  studios,
  studio,
  isAhead,
}: UsePaneAheadProps): StudioPane | null => {
  const read = useQuery({
    ...session.queries.studioQuery({ studioKey: studio?.key ?? null, libraryId }),
    enabled: isAhead,
  })
  return studio === null
    ? null
    : studioPaneOf({ studio, titles: read.data ?? null, studios, ...pictures })
}

type ReadyStudioProps = StudioScope & {
  session: AppQueries
  pictures: Pictures
  // The studio the page is on, known from the wall before its titles are read.
  studio: StudioRecord
  titles: StudioTitles | null
  // Every studio of the wall it is on, in the wall's order.
  studios: readonly StudioRecord[]
  // In place of the titles, while they are read or when they could not be.
  notice: PageNotice | null
}

/**
 * A studio once it is known, with the ones either side of it read ahead, so a step to one shows
 * it whole. A step puts the other in this one's place, so Back leaves the studios in one.
 */
const ReadyStudio = ({
  session,
  libraryId,
  pictures,
  studio,
  titles,
  studios,
  notice,
}: ReadyStudioProps) => {
  const router = useRouter()
  const change = useCallback(
    (studioKey: StudioRecord['key']) =>
      router.setParams({ [APP_ROUTE_PARAMS.studioKey]: studioKey }),
    [router],
  )
  const { goAll, close } = useStudioWays({ libraryId })
  const play = useStudioPlay({ session, titles })
  const either = studioNeighbours({ studios, studioKey: studio.key })
  const ahead = { session, libraryId, pictures, studios, isAhead: titles !== null }
  const previous = usePaneAhead({ ...ahead, studio: either?.previous ?? null })
  const next = usePaneAhead({ ...ahead, studio: either?.next ?? null })
  return (
    <StudioLayout
      neighbours={previous !== null && next !== null ? { previous, next } : null}
      notice={notice}
      onAll={goAll}
      onChange={change}
      onClose={close}
      onOpen={({ target }) => router.push(hrefOf(target))}
      play={play}
      studio={studioPaneOf({ studio, titles, studios, ...pictures })}
    />
  )
}

const STUDIO_VIEWS = routeViewsOf(ReadyStudio)

type TitlesNoticeOfProps = { titles: StudioTitles | null; error: Error | null }

const titlesNoticeOf = ({ titles, error }: TitlesNoticeOfProps): PageNotice | null => {
  if (titles !== null) return null
  return error === null ? loadingNotice(STUDIO_COPY.opening) : wordsNotice(error.message)
}

type ServerStudioProps = StudioScope & { session: AppQueries; studioKey: string | null }

const ServerStudio = ({ session, studioKey, libraryId }: ServerStudioProps) => {
  const { queries } = session
  const onBack = useGoBack()
  const pictures = usePictures(session)
  const sort = useStudioSort((state) => state.sort)
  const listed = useQuery(queries.studiosQuery(libraryId))
  const read = useQuery(queries.studioQuery({ studioKey, libraryId }))
  const studios = useMemo(
    () => sortStudios({ studios: listed.data ?? [], sort }),
    [listed.data, sort],
  )
  const titles = read.data ?? null
  const known = titles?.studio ?? studios.find(({ key }) => key === studioKey)
  const view = routeViewOf({
    page: routeState({ id: studioKey, query: { data: known, error: read.error } }),
    pictures,
    copy: STUDIO_COPY,
    onBack,
    ready: ({ data, pictures: shown }) => ({
      session,
      libraryId,
      pictures: shown,
      studio: data,
      titles,
      studios,
      notice: titlesNoticeOf({ titles, error: read.error }),
    }),
  })
  return <KeyedView<RouteViewProps<ReadyStudioProps>> view={view} views={STUDIO_VIEWS} />
}

/**
 * `/studios/[key]`: a studio, the whole screen in its own colour, with its shows and its movies
 * from every library, or `?library=` from that one alone.
 */
export const Studio = () => {
  const params = useLocalSearchParams()
  const key = params[APP_ROUTE_PARAMS.studioKey]
  const studioKey = isString(key) && key !== '' ? key : null
  const libraryId = routeIdOf(params[APP_ROUTE_PARAMS.library])
  return (
    <ServerScreen>
      {({ session }) => (
        <ServerStudio libraryId={libraryId} session={session} studioKey={studioKey} />
      )}
    </ServerScreen>
  )
}
