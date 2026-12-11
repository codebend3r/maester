import { create } from 'zustand'
import { keptInStorage, STORE_KEYS } from '@/stores/storage'

type WelcomeState = {
  // Whether this device has asked, after the first sign-in, how its viewer likes to watch; it asks once.
  hasSeenWelcome: boolean
  markSeen: () => void
}

// Whether the welcome has been shown on this device, kept across visits.
export const useWelcome = create<WelcomeState>()(
  keptInStorage({
    key: STORE_KEYS.welcome,
    name: 'raven/welcome',
    state: (set) => ({
      hasSeenWelcome: false,
      markSeen: () => set({ hasSeenWelcome: true }),
    }),
    keep: ({ hasSeenWelcome }) => ({ hasSeenWelcome }),
  }),
)
