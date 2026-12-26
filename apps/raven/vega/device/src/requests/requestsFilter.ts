import { create } from 'zustand'

type RequestsFilterState = {
  // Whether the pages of Requests' shelves leave out what is requested already.
  isHidingRequested: boolean
  setHidingRequested: (isHidingRequested: boolean) => void
}

/**
 * The "Hide requested" choice, one for every shelf's page and every visit, as on the web and the
 * device app. This app has no storage that outlives it, so the choice lasts until Raven is closed.
 */
export const useRequestsFilter = create<RequestsFilterState>((set) => ({
  isHidingRequested: false,
  setHidingRequested: (isHidingRequested) => set({ isHidingRequested }),
}))
