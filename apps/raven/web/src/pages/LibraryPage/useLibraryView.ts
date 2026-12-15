import { useQueryClient } from '@tanstack/react-query'
import {
  type Library,
  type LibraryViewChange,
  MEDIA_SORTS,
  coherentSettings,
  isLibraryView,
  openingSettings,
  withoutView,
  isMediaGroupBy,
  isMediaSort,
} from '@raven/core'
import { useCallback, useMemo, useState } from 'react'
import { api } from '@/lib/api'
import { ravenQueries } from '@/lib/queries'
import {
  afterLibraryView,
  afterRatingsSource,
  librarySettingsEdits,
  mutationKeys,
  useOptimisticMutation,
} from '@raven/ui/headless'
import { useFilledAddress } from '@/lib/useFilledAddress'
import { useAddressSearch } from '@/lib/useSearch'
import { PAGE_PARAMS } from '@/lib/appPaths'
import { type LibraryChoice, libraryChoiceOf, useLibraryViews } from '@/stores/libraryViews'

// A fresh deal for a random sort; the order holds while the page is open.
export const dealSeed = (): number => Math.floor(Math.random() * 2 ** 31)

/**
 * The view the address carries, `?q=&sort=&view=&group=`, so a refresh or a
 * shared link lands on the same search, order and layout; a sort or view it
 * leaves out is the one the library was last left in on this browser
 * (`useLibraryViews`), and the rest comes from `openingSettings`: the grid and
 * newest releases first, with the library's saved grouping.
 */
const viewFromUrl = (params: URLSearchParams): LibraryViewChange => {
  const sort = params.get(PAGE_PARAMS.sort)
  const view = params.get(PAGE_PARAMS.view)
  const group = params.get(PAGE_PARAMS.group)
  return {
    ...(isMediaSort(sort) ? { sort } : {}),
    ...(isLibraryView(view) ? { view } : {}),
    ...(isMediaGroupBy(group) ? { groupBy: group } : {}),
  }
}

type WriteViewProps = {
  params: URLSearchParams
  change: LibraryViewChange
}

// The address with `change` written into it.
const writeView = ({ params, change }: WriteViewProps): URLSearchParams => {
  const next = new URLSearchParams(params)
  if (change.sort != null) next.set(PAGE_PARAMS.sort, change.sort)
  if (change.view != null) next.set(PAGE_PARAMS.view, change.view)
  if (change.groupBy != null) next.set(PAGE_PARAMS.group, change.groupBy)
  return next
}

type MissingFromProps = { params: URLSearchParams; kept: LibraryChoice }

// What of the kept sort and view the address does not name.
const missingFrom = ({ params, kept }: MissingFromProps): LibraryViewChange => ({
  ...(kept.sort !== undefined && !params.has(PAGE_PARAMS.sort) ? { sort: kept.sort } : {}),
  ...(kept.view !== undefined && !params.has(PAGE_PARAMS.view) ? { view: kept.view } : {}),
})

// What of a change this browser keeps for the library: its sort and view.
const keptOf = ({ sort, view }: LibraryViewChange): LibraryChoice => ({
  ...(sort === undefined ? {} : { sort }),
  ...(view === undefined ? {} : { view }),
})

type UseViewSaveProps = {
  libraryId: number
  // What is read again once the save settles.
  after: typeof afterLibraryView
}

// A change to a library's view saved behind the page, shown at once and put back if it fails.
const useViewSave = ({ libraryId, after }: UseViewSaveProps) => {
  const queryClient = useQueryClient()
  return useOptimisticMutation({
    mutationKey: mutationKeys.libraryView(libraryId),
    mutationFn: api.setLibraryView,
    edits: ({ id, change }) =>
      librarySettingsEdits({ queries: ravenQueries, libraryId: id, change }),
    settle: () => after({ queryClient, libraryId }),
  })
}

type UseLibraryViewProps = { library: Library }

/**
 * How a library is being looked at: its opening settings under whatever the
 * address says, and the search. A change of sort, view or grouping rides in
 * the address and saves behind, and a rating sort's source saves alone; a
 * failed save puts the library back as it was
 * and says so. Laying a big listing out takes a while, so `shown` takes the
 * change at once, for the controls that name it, and `settings` follows once
 * the address has it, for the listing.
 */
export const useLibraryView = ({ library }: UseLibraryViewProps) => {
  const search = useAddressSearch()
  const [seed] = useState(dealSeed)
  const kept = useLibraryViews(({ choices }) => libraryChoiceOf({ choices, libraryId: library.id }))
  const remember = useLibraryViews((state) => state.remember)
  // The address with the kept sort and view written in where it names none of its own.
  const fill = useCallback(
    (params: URLSearchParams) => {
      const missing = missingFrom({ params, kept })
      return Object.keys(missing).length === 0 ? params : writeView({ params, change: missing })
    },
    [kept],
  )
  const { address, filled, setAddress } = useFilledAddress(fill)
  // What was asked for, until the address it was asked against gives way to one that carries it.
  const [request, setRequest] = useState<{
    change: LibraryViewChange
    against: URLSearchParams
  } | null>(null)
  const asked = request != null && request.against === address ? request.change : null
  // The address may ask for what the library's type cannot show; that is settled here, once.
  const settings = useMemo(
    () => coherentSettings({ ...openingSettings(library.settings), ...viewFromUrl(filled) }),
    [library.settings, filled],
  )
  const shown = useMemo(
    () =>
      coherentSettings({ ...openingSettings(library.settings), ...viewFromUrl(filled), ...asked }),
    [library.settings, filled, asked],
  )

  const save = useViewSave({ libraryId: library.id, after: afterLibraryView })
  // The server orders a rating sort by the source, so its listings are read again once it has it.
  const saveSource = useViewSave({ libraryId: library.id, after: afterRatingsSource })

  return {
    settings,
    shown,
    search,
    // The search once typing settles.
    query: search.query,
    // The random sort's deal; 0 for every other sort, so they share a cache entry.
    seed: settings.sort === MEDIA_SORTS.random ? seed : 0,
    change: (change: LibraryViewChange) => {
      setRequest({ change: { ...asked, ...change }, against: address })
      setAddress(writeView({ params: filled, change }), { replace: true })
      remember({ libraryId: library.id, choice: keptOf(change) })
      // The view is this browser's alone; the sort and grouping are saved to the library too.
      const saved = withoutView(change)
      if (Object.keys(saved).length === 0) return
      const { mutate } = saved.ratingsSource === undefined ? save : saveSource
      mutate({ id: library.id, change: saved })
    },
    saveError: save.failure ?? saveSource.failure,
  }
}
