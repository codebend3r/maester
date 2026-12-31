import { useEffect, useState } from 'react'

import { useNavigation } from '@/navigation/navigation'
import type { SCREEN_KINDS, Screen } from '@/navigation/screens'

// The pages that name a title's directors.
export type DirectedScreen = Screen<typeof SCREEN_KINDS.item | typeof SCREEN_KINDS.requestTitle>

/**
 * The director whose page this one was left for, whose name the remote opens on, or null. It is
 * taken off the stack once read, so Back from the player or another page opens on the button again.
 */
export const useOpeningDirector = (screen: DirectedScreen): number | null => {
  const replace = useNavigation((state) => state.replace)
  const [director] = useState(screen.director ?? null)
  useEffect(() => {
    if (screen.director === undefined) return
    const { director: _taken, ...rest } = screen
    replace(rest)
  }, [screen, replace])
  return director
}
