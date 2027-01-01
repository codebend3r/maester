import type { ScrobbleOutcome } from '@raven/core'
import { create } from 'zustand'

type ScrobbleReturnState = {
  // How Last.fm's sign-in ended, as the browser brought it back; null once Settings has moved on.
  outcome: ScrobbleOutcome | null
  setOutcome: (outcome: ScrobbleOutcome | null) => void
}

/**
 * What Last.fm's sign-in came to, handed from the address the browser comes back to
 * (`/scrobbling`) to Settings, which says it.
 */
export const useScrobbleReturn = create<ScrobbleReturnState>()((set) => ({
  outcome: null,
  setOutcome: (outcome) => set({ outcome }),
}))
