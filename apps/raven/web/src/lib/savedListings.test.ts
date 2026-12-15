import { describe, expect, it, jest } from 'bun:test'
import { QueryClient } from '@tanstack/react-query'
import { KEY_PREFIXES } from '@raven/ui/headless'
import { stopKeepingSaved } from '@/lib/keepSaved'
import type { ListingStore } from '@/lib/listingStore'
import { librariesQuery, ravenQueries } from '@/lib/queries'
import { keepListingsSaved, restoreListings, saveListings } from '@/lib/savedListings'
import { library, mediaItem } from '@/test/fixtures'
import { mediaIndexOf, mediaPageOf, showIndexOf, showPageOf } from '@/test/listings'

const memoryStore = (): ListingStore & { records: Map<string, unknown> } => {
  const records = new Map<string, unknown>()
  return {
    records,
    read: async (scope) => records.get(scope),
    write: async ({ scope, record }) => void records.set(scope, record),
    clear: async () => records.clear(),
  }
}

const listing = (id: number) => ({ libraryId: id, search: '', sort: 'title', seed: 0 }) as const

const items = [mediaItem({ id: 70, libraryId: 1 })]

const indexKey = (id: number) => ravenQueries.mediaIndexQuery(listing(id)).queryKey

const pageKey = (id: number) => ravenQueries.mediaPageQuery({ ...listing(id), offset: 0 }).queryKey

type ListedProps = { client: QueryClient; id: number; updatedAt?: number }

// A library's opening listing as a visit reads it: its index and its first page.
const list = ({ client, id, updatedAt }: ListedProps) => {
  client.setQueryData(indexKey(id), mediaIndexOf({ items }), { updatedAt })
  client.setQueryData(pageKey(id), mediaPageOf({ items }), { updatedAt })
}

type ReadProps = { client: QueryClient; id: number }

// The first page a restored library draws, if any was put back.
const read = ({ client, id }: ReadProps) => client.getQueryData(pageKey(id))

describe('saved listings', () => {
  it('brings a listing back as old as it was, for another visit to show first', async () => {
    const store = memoryStore()
    const first = new QueryClient()
    list({ client: first, id: 1, updatedAt: 1_000 })
    const libraries = [library({ id: 1 })]
    await saveListings({ store, scope: 'a', queryClient: first, libraries, now: 5_000 })

    const second = new QueryClient()
    await restoreListings({ store, scope: 'a', queryClient: second, libraries, now: 6_000 })
    expect(read({ client: second, id: 1 })).toEqual(mediaPageOf({ items }))
    expect(second.getQueryData(indexKey(1))).toEqual(mediaIndexOf({ items }))
    expect(second.getQueryState(indexKey(1))?.dataUpdatedAt).toBe(1_000)
    expect(second.getQueryState(pageKey(1))?.dataUpdatedAt).toBe(1_000)
  })

  it('keeps TV libraries as shows', async () => {
    const store = memoryStore()
    const first = new QueryClient()
    const index = showIndexOf({ shows: [] })
    const page = showPageOf({ shows: [] })
    first.setQueryData(ravenQueries.showIndexQuery(listing(1)).queryKey, index)
    first.setQueryData(ravenQueries.showPageQuery({ ...listing(1), offset: 0 }).queryKey, page)
    const libraries = [library({ id: 1, settings: { ...library().settings, kind: 'shows' } })]
    await saveListings({ store, scope: 'a', queryClient: first, libraries })

    const second = new QueryClient()
    await restoreListings({ store, scope: 'a', queryClient: second, libraries })
    expect<unknown>(second.getQueryData(ravenQueries.showIndexQuery(listing(1)).queryKey)).toEqual(
      index,
    )
    expect<unknown>(
      second.getQueryData(ravenQueries.showPageQuery({ ...listing(1), offset: 0 }).queryKey),
    ).toEqual(page)

    // A library whose type has changed since is not given another type's listing.
    const movies = [library({ id: 1 })]
    const third = new QueryClient()
    await restoreListings({ store, scope: 'a', queryClient: third, libraries: movies })
    expect(read({ client: third, id: 1 })).toBeUndefined()
  })

  it('never saves a locked library', async () => {
    const store = memoryStore()
    const client = new QueryClient()
    list({ client, id: 1 })
    const libraries = [library({ id: 1, settings: { ...library().settings, locked: true } })]
    await saveListings({ store, scope: 'a', queryClient: client, libraries })

    const open = [library({ id: 1 })]
    const second = new QueryClient()
    await restoreListings({ store, scope: 'a', queryClient: second, libraries: open })
    expect(read({ client: second, id: 1 })).toBeUndefined()
  })

  it('leaves out a library that has since been locked, deleted or re-sorted', async () => {
    const store = memoryStore()
    const client = new QueryClient()
    ;[1, 2, 3].forEach((id) => list({ client, id }))
    await saveListings({
      store,
      scope: 'a',
      queryClient: client,
      libraries: [1, 2, 3].map((id) => library({ id })),
    })

    const second = new QueryClient()
    await restoreListings({
      store,
      scope: 'a',
      queryClient: second,
      libraries: [
        library({ id: 1, settings: { ...library().settings, locked: true } }),
        library({ id: 3, settings: { ...library().settings, sort: 'added' } }),
      ],
    })
    expect([1, 2, 3].map((id) => read({ client: second, id }))).toEqual([
      undefined,
      undefined,
      undefined,
    ])
  })

  it('does not replace a listing already read this visit', async () => {
    const store = memoryStore()
    const first = new QueryClient()
    list({ client: first, id: 1 })
    const libraries = [library({ id: 1 })]
    await saveListings({ store, scope: 'a', queryClient: first, libraries })

    const second = new QueryClient()
    const fresh = mediaPageOf({ items: [] })
    second.setQueryData(pageKey(1), fresh)
    await restoreListings({ store, scope: 'a', queryClient: second, libraries })
    expect(read({ client: second, id: 1 })).toEqual(fresh)
  })

  it('ignores another account, an old record, another build and a damaged one', async () => {
    const store = memoryStore()
    const first = new QueryClient()
    list({ client: first, id: 1 })
    const libraries = [library({ id: 1 })]
    await saveListings({ store, scope: 'a', queryClient: first, libraries, now: 0 })

    type RestoreIntoProps = { scope: string; now: number }

    const restoreInto = async ({ scope, now }: RestoreIntoProps) => {
      const client = new QueryClient()
      await restoreListings({ store, scope, queryClient: client, libraries, now })
      return read({ client, id: 1 })
    }
    expect(await restoreInto({ scope: 'b', now: 1 })).toBeUndefined()
    expect(await restoreInto({ scope: 'a', now: 25 * 60 * 60_000 })).toBeUndefined()

    store.records.set('a', { version: 'older', savedAt: 0, listings: [] })
    expect(await restoreInto({ scope: 'a', now: 1 })).toBeUndefined()
    store.records.set('a', 'garbage')
    expect(await restoreInto({ scope: 'a', now: 1 })).toBeUndefined()
  })
})

describe('keepListingsSaved', () => {
  it('saves once a few seconds after listings change, however many changes come', async () => {
    jest.useFakeTimers()
    try {
      const store = memoryStore()
      const client = new QueryClient()
      client.setQueryData(librariesQuery.queryKey, [library({ id: 1 })])
      const stop = keepListingsSaved({ store, scope: 'a', queryClient: client })
      list({ client, id: 1 })
      list({ client, id: 1 })
      expect(store.records.size).toBe(0)
      jest.advanceTimersByTime(5_000)
      await Promise.resolve()
      expect(store.records.has('a')).toBe(true)
      stop()
    } finally {
      jest.useRealTimers()
    }
  })

  it('ignores other queries, and saves nothing once stopped', () => {
    jest.useFakeTimers()
    try {
      const store = memoryStore()
      const client = new QueryClient()
      const stop = keepListingsSaved({ store, scope: 'a', queryClient: client })
      client.setQueryData(KEY_PREFIXES.favourites, [])
      jest.advanceTimersByTime(10_000)
      expect(store.records.size).toBe(0)
      list({ client, id: 1 })
      stop()
      jest.advanceTimersByTime(10_000)
      expect(store.records.size).toBe(0)
    } finally {
      jest.useRealTimers()
    }
  })

  it('saves nothing more once every keeper is stopped, as when the account changes', () => {
    jest.useFakeTimers()
    try {
      const store = memoryStore()
      const client = new QueryClient()
      client.setQueryData(librariesQuery.queryKey, [library({ id: 1 })])
      keepListingsSaved({ store, scope: 'a', queryClient: client })
      list({ client, id: 1 })
      stopKeepingSaved()
      jest.advanceTimersByTime(10_000)
      expect(store.records.size).toBe(0)
    } finally {
      jest.useRealTimers()
    }
  })
})
