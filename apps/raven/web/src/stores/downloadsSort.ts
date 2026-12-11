import {
  FILE_SORT_FIELDS,
  isMediaSort,
  isRecord,
  type MediaSort,
  MEDIA_SORTS,
  SORT_FIELD_NAMES,
  sortParts,
} from '@raven/core'
import { create } from 'zustand'
import { keptInStorage, STORE_KEYS } from '@/stores/storage'

// What Manage sorts its titles on: their names, or the room their files take.
export const MANAGE_SORT_FIELDS = [SORT_FIELD_NAMES.title, SORT_FIELD_NAMES.size] as const

export type ManageSortField = (typeof MANAGE_SORT_FIELDS)[number]

export const isManageSortField = (value: unknown): value is ManageSortField =>
  MANAGE_SORT_FIELDS.some((field) => field === value)

// Every field Watch sorts on, since a download, a file, keeps the facts each needs.
export const WATCH_SORT_FIELDS = FILE_SORT_FIELDS

// A sort Manage offers: by title or by size, either way.
const isManageSort = (value: unknown): value is MediaSort =>
  isMediaSort(value) && isManageSortField(sortParts(value).field)

type DownloadsSortState = {
  manage: MediaSort
  watch: MediaSort
  // Deals the order of Watch's random sort; dealt again by Shuffle.
  seed: number
  setManage: (sort: MediaSort) => void
  setWatch: (sort: MediaSort) => void
  shuffle: () => void
}

// The sorts of Downloads' two tabs, each its own, kept across tab switches and visits.
export const useDownloadsSort = create<DownloadsSortState>()(
  keptInStorage({
    key: STORE_KEYS.downloadsSort,
    name: 'raven/downloadsSort',
    state: (set) => ({
      manage: MEDIA_SORTS.title,
      watch: MEDIA_SORTS.title,
      seed: Math.random(),
      setManage: (sort) => set({ manage: isManageSort(sort) ? sort : MEDIA_SORTS.title }),
      setWatch: (watch) => set({ watch }),
      shuffle: () => set({ seed: Math.random() }),
    }),
    keep: ({ manage, watch }) => ({ manage, watch }),
    restore: (saved) => {
      if (!isRecord(saved)) return {}
      return {
        ...(isManageSort(saved.manage) && { manage: saved.manage }),
        ...(isMediaSort(saved.watch) && { watch: saved.watch }),
      }
    },
  }),
)
