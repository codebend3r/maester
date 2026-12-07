import { create } from 'zustand'

/**
 * The places a library's page keeps for what its open tab brings: Play and
 * Shuffle beside the library's name, and the tab's tools (search, sort,
 * view, Select) beside the tabs.
 */
export const LIBRARY_SLOTS = { play: 'play', tools: 'tools' } as const

export type LibrarySlotName = (typeof LIBRARY_SLOTS)[keyof typeof LIBRARY_SLOTS]

type PlaceProps = { name: LibrarySlotName; element: HTMLElement | null }

type LibrarySlotsState = Record<LibrarySlotName, HTMLElement | null> & {
  place: (props: PlaceProps) => void
}

// Each place's element while the page that holds it is open, for a tab to draw into.
export const useLibrarySlots = create<LibrarySlotsState>((set) => ({
  [LIBRARY_SLOTS.play]: null,
  [LIBRARY_SLOTS.tools]: null,
  place: ({ name, element }) => set({ [name]: element }),
}))
