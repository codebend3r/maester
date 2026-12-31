import {
  LIBRARY_VIEWS,
  type Library as LibraryRecord,
  type PosterEntry,
  libraryIconOf,
  pickedCount,
  plural,
} from '@raven/core'
import { useRouter } from 'expo-router'
import { useMemo, useState } from 'react'

import { Grid, ToolFold, canFilter } from '@/layouts'
import { type FoldTurn, foldLabelOf } from '@/layouts/gridKit'
import { type PageNotice, loadingNotice, wordsNotice } from '@/layouts/loadingKit'
import { useGoBack } from '@/layouts/useGoBack'
import type { LibraryPage } from '@/libraryPages'
import { continueSectionsOf } from '@/queries/libraryGrid'
import { showArtIdsOf } from '@/queries/showArt'
import type { AppQueries } from '@/queries/useAppQueries'
import { usePictures } from '@/queries/usePictures'
import { useShowArts } from '@/queries/useShowArts'
import { hrefOf } from '@/routes'
import { LibraryFilter, type Narrowing } from '@/screens/LibraryFilters'
import { useShuffleAction } from '@/screens/LibraryToolbar'
import { type PageFrame, pageChromeOf } from '@/screens/PageTools'
import { IN_PROGRESS_COPY, LIBRARY_COPY } from '@/screens/copy'
import {
  IN_PROGRESS_SORTS,
  type InProgressOrder,
  inProgressInOrder,
  reversedInProgressOrder,
  startingInProgressOrder,
} from '@/screens/inProgressOrder'
import { useKeptInProgress } from '@/screens/useKeptInProgress'
import { APP_ICONS } from '@/theme/icons'

type InProgressSortFoldProps = {
  order: InProgressOrder
  onChange: (order: InProgressOrder) => void
}

// The way the order runs, and the press that turns it round.
const turnOf = ({ order, onChange }: InProgressSortFoldProps): FoldTurn => {
  const label = IN_PROGRESS_COPY.directions[order.sort][order.direction]
  return {
    label,
    accessibilityLabel: LIBRARY_COPY.order(label),
    icon: order.direction,
    onPress: () => onChange(reversedInProgressOrder(order)),
  }
}

const InProgressSortFold = ({ order, onChange }: InProgressSortFoldProps) => (
  <ToolFold
    accessibilityLabel={foldLabelOf({
      label: LIBRARY_COPY.sort,
      values: [IN_PROGRESS_COPY.sorts[order.sort]],
    })}
    choices={Object.values(IN_PROGRESS_SORTS).map((sort) => ({
      key: sort,
      label: IN_PROGRESS_COPY.sorts[sort],
      isOn: sort === order.sort,
      onPress: () => onChange(startingInProgressOrder(sort)),
    }))}
    icon={APP_ICONS.sort}
    label={LIBRARY_COPY.sort}
    turn={turnOf({ order, onChange })}
  >
    {null}
  </ToolFold>
)

export type InProgressGridProps = Narrowing & {
  session: AppQueries
  library: LibraryRecord
  entries: readonly PosterEntry[]
  frame: PageFrame<LibraryPage>
}

/**
 * A library's In progress page: its videos with a saved spot, most recently watched first until
 * another order is picked, wide as Home's shelf draws them, under the library's name and the way
 * to its listing.
 */
export const InProgressGrid = ({
  session,
  library,
  entries,
  frame,
  filters,
  onFilter,
}: InProgressGridProps) => {
  const { server, api, queries } = session
  const router = useRouter()
  const goBack = useGoBack()
  const pictures = usePictures({ server, api })
  const [order, setOrder] = useState(() => startingInProgressOrder(IN_PROGRESS_SORTS.watched))
  const { facets, kept } = useKeptInProgress({ queries, library, entries, filters })
  const listed = useMemo(() => inProgressInOrder({ entries: kept ?? [], order }), [kept, order])
  // Only the cards on or near the screen wear their show's art, so only theirs is read.
  const [reached, setReached] = useState(0)
  const arts = useShowArts({ queries, ids: showArtIdsOf(listed.slice(0, reached)), pictures })
  const sections =
    pictures === null ? [] : continueSectionsOf({ entries: listed, arts, ...pictures })
  const shuffle = useShuffleAction({
    library,
    choicesOf: async () => listed.map((entry) => entry.media),
  })
  const notice = ((): PageNotice | null => {
    if (entries.length === 0) return wordsNotice(LIBRARY_COPY.nothingInProgress)
    if (listed.length > 0) return null
    return kept === null
      ? loadingNotice(LIBRARY_COPY.gathering.videos)
      : wordsNotice(LIBRARY_COPY.nothingFiltered)
  })()
  // Under the thumb the page keeps the server's order, so its sort comes and goes with the filters.
  return (
    <Grid
      {...pageChromeOf({
        frame,
        actions: [shuffle],
        tools: canFilter && entries.length > 0 && (
          <>
            <LibraryFilter
              facets={facets}
              filters={filters}
              library={library}
              onFilter={onFilter}
            />
            <InProgressSortFold onChange={setOrder} order={order} />
          </>
        ),
      })}
      icon={libraryIconOf(library.settings)}
      isNarrowed={pickedCount(filters) > 0}
      jump={null}
      line={plural({ n: listed.length, ...LIBRARY_COPY.inProgress })}
      notice={notice}
      onBack={goBack}
      onCardsReached={setReached}
      onOpen={({ target }) => router.push(hrefOf(target))}
      search={null}
      sections={sections}
      title={library.name}
      view={LIBRARY_VIEWS.grid}
    />
  )
}
