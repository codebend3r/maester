import { beforeEach, describe, expect, it } from 'bun:test'
import { DEFAULT_STUDIO_SORT, SORT_DIRECTIONS, STUDIO_SORT_FIELDS } from '@raven/core'
import type { StateStorage } from 'zustand/middleware'

import { STUDIO_SORT_KEY, configureStudioSort, useStudioSort } from '@/stores/studioSort'

const BY_NAME = { field: STUDIO_SORT_FIELDS.name, direction: SORT_DIRECTIONS.descending }

const memoryStorage = (saved?: unknown) => {
  const items = new Map(
    saved === undefined ? [] : [[STUDIO_SORT_KEY, JSON.stringify({ state: saved, version: 0 })]],
  )
  const storage: StateStorage = {
    getItem: (name) => items.get(name) ?? null,
    setItem: (name, value) => {
      items.set(name, value)
    },
    removeItem: (name) => {
      items.delete(name)
    },
  }
  return { storage, items }
}

describe('useStudioSort', () => {
  beforeEach(() => useStudioSort.setState({ sort: DEFAULT_STUDIO_SORT }))

  it('starts with the most titles first', () => {
    expect(useStudioSort.getState().sort).toEqual({
      field: STUDIO_SORT_FIELDS.titles,
      direction: SORT_DIRECTIONS.descending,
    })
  })

  it('keeps the order picked, and opens in it the next time', async () => {
    const { storage, items } = memoryStorage()
    await configureStudioSort({ storage })
    useStudioSort.getState().setSort(BY_NAME)
    expect(items.get(STUDIO_SORT_KEY)).toContain(STUDIO_SORT_FIELDS.name)

    const kept = memoryStorage({ sort: BY_NAME })
    useStudioSort.setState({ sort: DEFAULT_STUDIO_SORT })
    await configureStudioSort({ storage: kept.storage })
    expect(useStudioSort.getState().sort).toEqual(BY_NAME)
  })

  it('opens in its own order when what was kept is none it knows', async () => {
    await configureStudioSort({
      storage: memoryStorage({ sort: { field: 'colour', direction: 'sideways' } }).storage,
    })
    expect(useStudioSort.getState().sort).toEqual(DEFAULT_STUDIO_SORT)
  })
})
