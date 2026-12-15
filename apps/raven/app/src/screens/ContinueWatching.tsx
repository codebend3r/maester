import { LIBRARY_VIEWS, plural } from '@raven/core'
import {
  CONTINUE_WATCHING_SHARED_COPY,
  KeyedView,
  type ViewOf,
  type ViewsOf,
} from '@raven/ui/headless'
import { useQuery } from '@tanstack/react-query'
import { useRouter } from 'expo-router'
import { useState } from 'react'

import { Grid, Loading } from '@/layouts'
import type { GridProps } from '@/layouts/gridKit'
import { type LoadingProps, type PageNotice, wordsNotice } from '@/layouts/loadingKit'
import { useGoBack } from '@/layouts/useGoBack'
import type { ShelfCard } from '@/queries/cards'
import { continueSectionsOf } from '@/queries/libraryGrid'
import { showArtIdsOf } from '@/queries/showArt'
import type { AppQueries } from '@/queries/useAppQueries'
import { ServerScreen } from '@/screens/ServerScreen'
import { usePictures } from '@/queries/usePictures'
import { useShowArts } from '@/queries/useShowArts'
import { hrefOf } from '@/routes'
import { LIBRARY_COPY } from '@/screens/copy'

// What the page draws: the mark while what is in progress is read, then the cards.
const CONTINUE_VIEW_KEYS = { loading: 'loading', grid: 'grid' } as const

type ContinueViewProps = {
  [CONTINUE_VIEW_KEYS.loading]: LoadingProps
  [CONTINUE_VIEW_KEYS.grid]: GridProps
}

const CONTINUE_VIEWS = {
  [CONTINUE_VIEW_KEYS.loading]: Loading,
  [CONTINUE_VIEW_KEYS.grid]: Grid,
} as const satisfies ViewsOf<ContinueViewProps>

type ServerContinueWatchingProps = { session: AppQueries }

const ServerContinueWatching = ({ session }: ServerContinueWatchingProps) => {
  const { server, api, queries } = session
  const router = useRouter()
  const back = useGoBack()
  const inProgress = useQuery(queries.homeInProgressQuery)
  const pictures = usePictures({ server, api })
  const entries = inProgress.data ?? []
  // Only the cards on or near the screen wear their show's art, so only theirs is read.
  const [reached, setReached] = useState(0)
  const arts = useShowArts({ queries, ids: showArtIdsOf(entries.slice(0, reached)), pictures })
  const sections = pictures === null ? [] : continueSectionsOf({ entries, arts, ...pictures })
  const notice = ((): PageNotice | null => {
    if (inProgress.error !== null) return wordsNotice(inProgress.error.message)
    return entries.length === 0 ? wordsNotice(CONTINUE_WATCHING_SHARED_COPY.empty) : null
  })()

  const line =
    entries.length === 0 ? null : plural({ n: entries.length, ...LIBRARY_COPY.inProgress })

  const view: ViewOf<ContinueViewProps> = inProgress.isPending
    ? {
        key: CONTINUE_VIEW_KEYS.loading,
        props: { label: CONTINUE_WATCHING_SHARED_COPY.loading, onBack: back },
      }
    : {
        key: CONTINUE_VIEW_KEYS.grid,
        props: {
          icon: null,
          jump: null,
          line,
          notice,
          onBack: back,
          onCardsReached: setReached,
          onOpen: ({ target }: ShelfCard) => router.push(hrefOf(target)),
          search: null,
          sections,
          title: CONTINUE_WATCHING_SHARED_COPY.title,
          toolbar: null,
          view: LIBRARY_VIEWS.grid,
        },
      }
  return <KeyedView<ContinueViewProps> view={view} views={CONTINUE_VIEWS} />
}

/**
 * `/continue-watching`: every video in progress across the libraries the viewer may see, as
 * the web's page lists them, most recently watched first, each the wide resume card Home's
 * shelf draws. A card opens its page. Each server gets a page of its own.
 */
export const ContinueWatching = () => {
  return (
    <ServerScreen>{({ session }) => <ServerContinueWatching session={session} />}</ServerScreen>
  )
}
