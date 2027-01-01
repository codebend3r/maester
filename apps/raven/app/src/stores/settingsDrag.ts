import { create } from 'zustand'

type SettingsDragState = {
  // Whether a pinned library is under a finger being dragged.
  isDragging: boolean
  setDragging: (isDragging: boolean) => void
}

// What holds Settings' page still while one of its rows is dragged: the list says it, the page reads it.
export const useSettingsDrag = create<SettingsDragState>()((set) => ({
  isDragging: false,
  setDragging: (isDragging) => set({ isDragging }),
}))
