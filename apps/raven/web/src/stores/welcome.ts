import { isRecord } from '@raven/core'
import { create } from 'zustand'
import { keptInStorage, STORE_KEYS } from '@/stores/storage'

/**
 * Which welcome this build asks. Raise it when the welcome gains a question every viewer should
 * answer, as it did for video quality: each device is then asked once more, its earlier answers
 * filled in. A device that saw the welcome before editions were counted reads as having seen none.
 */
export const WELCOME_EDITION = 2

type WelcomeState = {
  // The edition of the welcome this device was last shown, 0 when never; set as it opens.
  seenEdition: number
  markSeen: () => void
}

// The edition a saved state names, since anything may sit in localStorage.
const restoreWelcome = (saved: unknown): Partial<WelcomeState> =>
  isRecord(saved) && typeof saved.seenEdition === 'number' ? { seenEdition: saved.seenEdition } : {}

// Which welcome has been shown on this device, kept across visits.
export const useWelcome = create<WelcomeState>()(
  keptInStorage({
    key: STORE_KEYS.welcome,
    name: 'raven/welcome',
    state: (set) => ({
      seenEdition: 0,
      markSeen: () => set({ seenEdition: WELCOME_EDITION }),
    }),
    keep: ({ seenEdition }) => ({ seenEdition }),
    restore: restoreWelcome,
  }),
)

// Whether this device has yet to be shown the welcome this build asks.
export const isWelcomeOwed = (): boolean => useWelcome.getState().seenEdition < WELCOME_EDITION
