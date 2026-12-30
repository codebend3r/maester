import { create } from 'zustand'

import type { ShelfCard } from '@/queries/cards'

type GridFocusState = {
  // The card of a TV's grid the remote was on last; null before it was on any.
  card: ShelfCard | null
  note: (card: ShelfCard) => void
  forget: () => void
}

/**
 * Where the remote stands in a TV's grid. The page's backdrop and its jump rail follow it from
 * here, so moving from card to card draws those two again and never the grid.
 */
export const useGridFocus = create<GridFocusState>()((set) => ({
  card: null,
  note: (card) => set({ card }),
  forget: () => set({ card: null }),
}))
