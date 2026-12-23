import { DEFAULT_STUDIO_SORT, type StudioSort, isRecord, isStudioSort } from '@raven/core'
import { loadPersisted } from '@raven/native/headless'
import { UNCONFIGURED_STORAGE } from '@raven/ui/headless'
import { create } from 'zustand'
import { type StateStorage, createJSONStorage, persist } from 'zustand/middleware'

// The key the order is stored under.
export const STUDIO_SORT_KEY = 'raven-studio-sort'

type StudioSortState = {
  sort: StudioSort
  setSort: (sort: StudioSort) => void
}

// What was read back, kept only where it is an order the studios can be in.
const sortOf = (saved: unknown): StudioSort =>
  isRecord(saved) && isStudioSort(saved.sort) ? saved.sort : DEFAULT_STUDIO_SORT

/**
 * The order the studios are in on this device, one for every wall of them and kept across
 * launches, as Raven web's is: a studio's page steps to the one before and after it in the same
 * order.
 */
export const useStudioSort = create<StudioSortState>()(
  persist(
    (set) => ({
      sort: DEFAULT_STUDIO_SORT,
      setSort: (sort) => set({ sort }),
    }),
    {
      name: STUDIO_SORT_KEY,
      storage: createJSONStorage(() => UNCONFIGURED_STORAGE),
      skipHydration: true,
      partialize: ({ sort }) => ({ sort }),
      merge: (saved, current) => ({ ...current, sort: sortOf(saved) }),
    },
  ),
)

type ConfigureStudioSortProps = { storage: StateStorage }

// Gives the order its storage, AsyncStorage in the app, and reads it back from it.
export const configureStudioSort = async ({ storage }: ConfigureStudioSortProps) => {
  await loadPersisted({ store: useStudioSort, storage })
}
