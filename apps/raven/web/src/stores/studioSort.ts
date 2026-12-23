import { DEFAULT_STUDIO_SORT, type StudioSort, isRecord, isStudioSort } from '@raven/core'
import { create } from 'zustand'
import { STORE_KEYS, keptInStorage } from '@/stores/storage'

type StudioSortState = {
  sort: StudioSort
  setSort: (sort: StudioSort) => void
}

/**
 * The order the studios are in, one for every wall of them and kept across visits: a studio's page
 * steps to the one before and after it in the same order.
 */
export const useStudioSort = create<StudioSortState>()(
  keptInStorage({
    key: STORE_KEYS.studioSort,
    name: 'raven/studioSort',
    state: (set) => ({
      sort: DEFAULT_STUDIO_SORT,
      setSort: (sort) => set({ sort }),
    }),
    keep: ({ sort }) => ({ sort }),
    restore: (saved) => (isRecord(saved) && isStudioSort(saved.sort) ? { sort: saved.sort } : {}),
  }),
)
