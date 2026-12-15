import {
  type DataTag,
  type Query,
  type QueryClient,
  type QueryKey,
  hashKey,
} from '@tanstack/react-query'
import {
  type Guard,
  type ShelfOrder,
  isHero,
  isHomeRow,
  isNumber,
  isPosterEntries,
  isShelfOrder,
  isString,
  listOf,
  nullable,
  object,
} from '@raven/core'
import { KEY_PREFIXES } from '@raven/ui/headless'
import { keepSaved } from '@/lib/keepSaved'
import type { ListingStore } from '@/lib/listingStore'
import { heroQuery, homeInProgressQuery, homeRowQuery } from '@/lib/queries'
import { ravenVersion } from '@/lib/version'

// A saved home older than this is not trusted to be worth showing first.
const MAX_AGE_MS = 24 * 60 * 60_000

// The store keeps an account's listings under its scope; its home sits beside them under this prefix.
const HOME_RECORD_PREFIX = 'home:'

const recordKeyOf = (scope: string) => `${HOME_RECORD_PREFIX}${scope}`

const savedAs = <T>(guard: Guard<T>) => nullable(object({ updatedAt: isNumber, data: guard }))

/**
 * What is kept for one account: what is in progress, the hero, and each library's row read
 * so far, as last read, and the build that read them.
 */
const isRecord = object({
  version: isString,
  savedAt: isNumber,
  inProgress: savedAs(isPosterEntries),
  hero: savedAs(isHero),
  rows: listOf(
    object({ libraryId: isNumber, order: isShelfOrder, updatedAt: isNumber, data: isHomeRow }),
  ),
})

type SavedEntryProps = { queryClient: QueryClient; queryKey: readonly unknown[] }

const savedEntryOf = ({ queryClient, queryKey }: SavedEntryProps) => {
  const state = queryClient.getQueryState(queryKey)
  return state == null || state.data === undefined
    ? null
    : { updatedAt: state.dataUpdatedAt, data: state.data }
}

type RowKey = { libraryId: number; order: ShelfOrder }

// The library and order a home row's query key names, or null for any other key.
const rowKeyOf = (queryKey: QueryKey): RowKey | null => {
  const [first, second, libraryId, order, ...rest] = queryKey
  const isRow =
    first === KEY_PREFIXES.homeRows[0] &&
    second === KEY_PREFIXES.homeRows[1] &&
    rest.length === 0 &&
    isNumber(libraryId) &&
    isShelfOrder(order)
  return isRow ? { libraryId, order } : null
}

// Every home row that has been read, with its library, order and when it was read.
const savedRowsOf = (queryClient: QueryClient) =>
  queryClient
    .getQueryCache()
    .findAll({ queryKey: KEY_PREFIXES.homeRows })
    .flatMap((query) => {
      const key = rowKeyOf(query.queryKey)
      const { data, dataUpdatedAt } = query.state
      return key === null || data === undefined ? [] : [{ ...key, updatedAt: dataUpdatedAt, data }]
    })

type SaveHomeProps = {
  store: ListingStore
  scope: string
  queryClient: QueryClient
  now?: number
}

// Keeps home's cached in progress, hero and rows under `scope`.
export const saveHome = async ({
  store,
  scope,
  queryClient,
  now = Date.now(),
}: SaveHomeProps): Promise<void> => {
  await store.write({
    scope: recordKeyOf(scope),
    record: {
      version: ravenVersion,
      savedAt: now,
      inProgress: savedEntryOf({ queryClient, queryKey: homeInProgressQuery.queryKey }),
      hero: savedEntryOf({ queryClient, queryKey: heroQuery.queryKey }),
      rows: savedRowsOf(queryClient),
    },
  })
}

type SeedProps<T> = {
  queryClient: QueryClient
  queryKey: DataTag<QueryKey, T, Error>
  saved: { updatedAt: number; data: T } | null
}

/**
 * Puts one saved query back, unless it was not saved or was already read this visit, and marks it
 * stale: a save from moments ago is still inside the query's stale time, so the page would draw it
 * and never ask again, missing what changed since, such as a film just played.
 */
const seed = <T>({ queryClient, queryKey, saved }: SeedProps<T>): void => {
  if (saved === null || queryClient.getQueryData(queryKey) !== undefined) return
  queryClient.setQueryData(queryKey, saved.data, { updatedAt: saved.updatedAt })
  // Marking it stale fetches nothing, so there is no answer to wait for or fail.
  queryClient
    .invalidateQueries({ queryKey, exact: true, refetchType: 'none' })
    .catch(() => undefined)
}

type RestoreHomeProps = SaveHomeProps

/**
 * Puts the saved home back in the cache, as old as it was when read so the
 * page draws it at once and still asks again. Nothing replaces what was
 * already read this visit, and a record from another build or a day ago is
 * left alone.
 */
export const restoreHome = async ({
  store,
  scope,
  queryClient,
  now = Date.now(),
}: RestoreHomeProps): Promise<void> => {
  const record = await store.read(recordKeyOf(scope))
  if (!isRecord(record) || record.version !== ravenVersion || now - record.savedAt > MAX_AGE_MS) {
    return
  }
  seed({ queryClient, queryKey: homeInProgressQuery.queryKey, saved: record.inProgress })
  seed({ queryClient, queryKey: heroQuery.queryKey, saved: record.hero })
  record.rows.forEach(({ libraryId, order, ...saved }) =>
    seed({ queryClient, queryKey: homeRowQuery({ libraryId, order }).queryKey, saved }),
  )
}

// Read when asked, not when the module loads: `queries` reaches this module through the session's sign out.
const isSavedQuery = ({ queryKey, queryHash }: Query): boolean =>
  [homeInProgressQuery.queryKey, heroQuery.queryKey].some(
    (saved) => hashKey(saved) === queryHash,
  ) || rowKeyOf(queryKey) !== null

type KeepHomeProps = {
  store: ListingStore
  scope: string
  queryClient: QueryClient
  signal: AbortSignal
}

// Puts back what was saved, then keeps home saved until `signal` aborts.
export const keepHome = async ({
  store,
  scope,
  queryClient,
  signal,
}: KeepHomeProps): Promise<void> => {
  await restoreHome({ store, scope, queryClient })
  if (signal.aborted) return
  const stop = keepSaved({
    queryClient,
    isSaved: isSavedQuery,
    save: () => saveHome({ store, scope, queryClient }),
  })
  signal.addEventListener('abort', stop, { once: true })
}
