import { TOAST_MS, failureCopyOf } from '@raven/wren'
import { create } from 'zustand'

type ToastState = {
  // What the toast says, or null while none shows.
  message: string | null
  // Shows a message, in place of any showing, for a couple of seconds.
  show: (message: string) => void
  hide: () => void
}

let hideTimer: TimerHandle | null = null

const stopTimer = (): void => {
  if (hideTimer !== null) clearTimeout(hideTimer)
  hideTimer = null
}

// The one toast every screen raises: "Added to Road trip". Each app's `ToastHost` draws it.
export const useToast = create<ToastState>()((set) => ({
  message: null,
  show: (message) => {
    stopTimer()
    hideTimer = setTimeout(() => set({ message: null }), TOAST_MS)
    set({ message })
  },
  hide: () => {
    stopTimer()
    set({ message: null })
  },
}))

// Says in the toast that something failed, in Wren's words for why (`failureCopyOf`).
export const toastFailure = (error: unknown): void => useToast.getState().show(failureCopyOf(error))
