import {
  STUDIOS_COPY,
  STUDIO_SORT_FIELDS,
  type Studio,
  reversedDirection,
  searchStudios,
  sortStudios,
  startingStudioSort,
} from '@raven/core'
import { type Search, useSearch } from '@raven/ui/headless'
import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'

import { Picker, SearchField, ToolButton, ToolFold, canDrawPages } from '@/layouts'
import { type GridProps, foldLabelOf } from '@/layouts/gridKit'
import { type PageNotice, loadingNotice, wordsNotice } from '@/layouts/loadingKit'
import { SEARCH_SIZES } from '@/layouts/searchKit'
import { studioSectionsOf } from '@/queries/studioCards'
import type { AppQueries } from '@/queries/useAppQueries'
import { usePictures } from '@/queries/usePictures'
import { STUDIO_COPY } from '@/screens/copy'
import { useStudioSort } from '@/stores/studioSort'
import { APP_ICONS } from '@/theme/icons'

const FIELDS = Object.values(STUDIO_SORT_FIELDS)

/**
 * The studios' sort and its order, a button each as a library's are: on a phone the sort's lists
 * the fields in a sheet, and the order's turns it round.
 */
const StudioSortTools = () => {
  const { field, direction } = useStudioSort((state) => state.sort)
  const setSort = useStudioSort((state) => state.setSort)
  const order = STUDIOS_COPY.directions[field][direction]
  return (
    <ToolFold
      accessibilityLabel={foldLabelOf({
        label: STUDIOS_COPY.sort,
        values: [STUDIOS_COPY.sortFields[field]],
      })}
      beside={
        <ToolButton
          accessibilityLabel={STUDIO_COPY.order(order)}
          icon={direction}
          label={order}
          onPress={() => setSort({ field, direction: reversedDirection(direction) })}
        />
      }
      choices={FIELDS.map((each) => ({
        key: each,
        label: STUDIOS_COPY.sortFields[each],
        isOn: each === field,
        onPress: () => setSort(startingStudioSort(each)),
      }))}
      icon={APP_ICONS.sort}
      label={STUDIOS_COPY.sort}
      text={STUDIOS_COPY.sortFields[field]}
    >
      <Picker
        icon={APP_ICONS.sort}
        label={STUDIOS_COPY.sort}
        onChoose={(each) => setSort(startingStudioSort(each))}
        options={FIELDS.map((each) => ({ key: each, label: STUDIOS_COPY.sortFields[each] }))}
        value={field}
      />
    </ToolFold>
  )
}

type StudiosNoticeOfProps = {
  // Every studio read; null until they are, or when they could not be.
  studios: readonly Studio[] | null
  // Whether the search leaves any to show.
  hasMatches: boolean
  query: string
  error: Error | null
}

// What stands in place of the tiles: the loading mark, why there are none, or that the search finds none.
const studiosNoticeOf = ({
  studios,
  hasMatches,
  query,
  error,
}: StudiosNoticeOfProps): PageNotice | null => {
  if (studios === null) {
    return error === null ? loadingNotice(STUDIO_COPY.gathering) : wordsNotice(error.message)
  }
  if (studios.length === 0) return wordsNotice(STUDIOS_COPY.empty)
  return hasMatches ? null : wordsNotice(STUDIOS_COPY.noMatch(query))
}

type StudioToolsProps = { search: Search; hasMatches: boolean }

// The touch screens' toolbar: the sort and its order, and once a search finds none, the way back to them all.
const TouchTools = ({ search, hasMatches }: StudioToolsProps) => (
  <>
    <StudioSortTools />
    {!hasMatches && (
      <ToolButton
        accessibilityLabel={STUDIOS_COPY.clearSearch}
        icon={APP_ICONS.close}
        label={STUDIOS_COPY.clearSearch}
        onPress={() => search.searchFor('')}
      />
    )}
  </>
)

type StudioSearchProps = { search: Search }

const StudioSearch = ({ search }: StudioSearchProps) => (
  <SearchField label={STUDIOS_COPY.search} search={search} size={SEARCH_SIZES.compact} />
)

type UseStudioWallProps = {
  session: AppQueries
  // The library whose studios are shown; null for every library's.
  libraryId: number | null
}

type StudioWall = {
  // What a wall of studios hands its grid.
  grid: Pick<GridProps, 'sections' | 'notice' | 'search' | 'isSearched' | 'finder' | 'hasSizes'>
  // The page's own tools, where the grid's toolbar holds them.
  tools: GridProps['toolbar']
  // How many studios there are in all; null until they are read.
  count: number | null
}

/**
 * A wall of studios, every library's or one library's own: a tile each in the order picked,
 * those the search finds. Under the thumb the search and the sort stand where any grid's do; on
 * a TV, whose toolbar holds a library's pages, they are a row of their own.
 */
export const useStudioWall = ({ session, libraryId }: UseStudioWallProps): StudioWall => {
  const listed = useQuery(session.queries.studiosQuery(libraryId))
  const pictures = usePictures(session)
  const sort = useStudioSort((state) => state.sort)
  const search = useSearch({ initial: '' })
  const studios = listed.data ?? null
  const { query } = search
  // A library can have thousands, each searched and a tile to build: done again only for another search, sort or read.
  const found = useMemo(() => searchStudios({ studios: studios ?? [], query }), [studios, query])
  const sections = useMemo(
    () =>
      pictures === null
        ? []
        : studioSectionsOf({
            studios: sortStudios({ studios: found, sort }),
            libraryId,
            ...pictures,
          }),
    [found, sort, libraryId, pictures],
  )
  const hasMatches = found.length > 0 || studios === null || studios.length === 0
  const field = <StudioSearch search={search} />
  const grid = {
    isSearched: search.text !== '',
    hasSizes: false,
    notice: studiosNoticeOf({ studios, hasMatches, query, error: listed.error }),
    sections,
  }
  const count = studios?.length ?? null
  if (canDrawPages) {
    return {
      grid: { ...grid, search: field },
      tools: <TouchTools hasMatches={hasMatches} search={search} />,
      count,
    }
  }
  const finder = (
    <>
      {field}
      <StudioSortTools />
    </>
  )
  return { grid: { ...grid, search: null, finder }, tools: null, count }
}
