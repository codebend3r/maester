import { create } from 'zustand'
import { keptInStorage, STORE_KEYS } from '@/stores/storage'

type WelcomeState = {
  // Whether this device has ever shown the welcome; set as it opens, and never unset but by clearing the site's storage.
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
