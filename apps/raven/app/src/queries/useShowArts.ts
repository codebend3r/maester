import type { ItemDetails } from '@raven/core'
import { type UseQueryResult, useQueries } from '@tanstack/react-query'
import { useCallback } from 'react'

import type { Pictures } from '@/queries/cards'
import { type ShowArts, showArtsOf } from '@/queries/showArt'
import type { AppQueries } from '@/queries/useAppQueries'

const NO_ARTS: ShowArts = new Map()

const NO_LIBRARIES: ReadonlyMap<number, number> = new Map()

type UseShowArtsProps = {
  queries: AppQueries['queries']
  // The shows and films whose art is wanted, by item id.
  ids: readonly number[]
  // The library each is shown as, by item id, which may have chosen art of its own; one not named wears the title's.
  libraries?: ReadonlyMap<number, number>
  pictures: Pictures | null
}

/**
 * Each show's or film's title art and backdrop, by item id, for the cards that wear them. A
 * summary carries neither a logo's version nor an episode's show's backdrop, so each item's
 * page is read for them, once, through the query cache the pages share; one not read yet is
 * left out. The map is the same until a page lands or the pictures change, so Home builds its
 * shelves again only then.
 */
export const useShowArts = ({
  queries,
  ids,
  libraries = NO_LIBRARIES,
  pictures,
}: UseShowArtsProps): ShowArts => {
  const combine = useCallback(
    (results: UseQueryResult<ItemDetails>[]): ShowArts =>
      pictures === null
        ? NO_ARTS
        : showArtsOf({ items: results.flatMap(({ data }) => data ?? []), libraries, pictures }),
    [libraries, pictures],
  )
  return useQueries({ queries: [...new Set(ids)].map((id) => queries.itemQuery(id)), combine })
}
