import { create } from 'zustand'

import { HOME_SCREEN, type Screen } from '@/navigation/screens'

// The event Vega sends when the remote's Back is pressed.
export const BACK_EVENT = 'hardwareBackPress'

type NavigationState = {
  // Home at the bottom, the screen on show at the top.
  stack: readonly Screen[]
  open: (screen: Screen) => void
  // Swaps the screen on show for `screen`, so Back skips it: the player moving on to what plays next.
  replace: (screen: Screen) => void
  // Home alone again, for an account that has just signed in or out.
  restart: () => void
  // Back to the screen below; false on Home, where Back leaves the app.
  back: () => boolean
}

export const useNavigation = create<NavigationState>((set, get) => ({
  stack: [HOME_SCREEN],
  open: (screen) => set(({ stack }) => ({ stack: [...stack, screen] })),
  replace: (screen) => set(({ stack }) => ({ stack: [...stack.slice(0, -1), screen] })),
  restart: () => set({ stack: [HOME_SCREEN] }),
  back: () => {
    const { stack } = get()
    if (stack.length <= 1) return false
    set({ stack: stack.slice(0, -1) })
    return true
  },
}))

// The screen on show.
export const topOf = (stack: readonly Screen[]): Screen => stack.at(-1) ?? HOME_SCREEN
