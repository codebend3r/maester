import type { PosterEntry } from '@raven/core'
import { type SignedInShelfProps, useTopShelf } from '@raven/top-shelf'
import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'

import { continueShownOf } from '@/queries/homeShelves'
import { showArtIdsOf } from '@/queries/showArt'
import type { AppQueries } from '@/queries/useAppQueries'
import { usePictures } from '@/queries/usePictures'
import { useShowArts } from '@/queries/useShowArts'
import { continueShelfOf } from '@/topShelf/topShelf'

// One empty list while what is in progress is read, so the art's ids are not worked out again for a new one.
const NO_ENTRIES: readonly PosterEntry[] = []

/**
 * Keeps raven's Top Shelf on Continue watching, read through the cache Home reads it from
 * (`GET /api/home/in-progress`), with the art of only the titles it shows.
 */
export const ContinueShelf = ({ session }: SignedInShelfProps<AppQueries>) => {
  const inProgress = useQuery(session.queries.homeInProgressQuery)
  const pictures = usePictures(session)
  const entries = inProgress.data ?? NO_ENTRIES
  const arts = useShowArts({
    queries: session.queries,
    ids: showArtIdsOf(continueShownOf(entries)),
    pictures,
  })
  const shelf = useMemo(
    () =>
      inProgress.data === undefined || pictures === null
        ? null
        : continueShelfOf({ entries: inProgress.data, arts, ...pictures }),
    [inProgress.data, arts, pictures],
  )
  useTopShelf(shelf)
  return null
}
