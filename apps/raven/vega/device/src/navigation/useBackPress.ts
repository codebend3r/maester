import { useEffect, useEffectEvent } from 'react'
import { BackHandler } from 'react-native'

import { BACK_EVENT } from '@/navigation/navigation'

type UseBackPressProps = {
  // Whether Back is this screen's piece to answer now; off, the press goes to whatever is under it.
  isActive: boolean
  onBack: () => void
}

/**
 * The remote's Back for something standing over its screen, a sheet or a card: the newest
 * listener answers first, so Back closes it and the screen under it stays.
 */
export const useBackPress = ({ isActive, onBack }: UseBackPressProps): void => {
  const answer = useEffectEvent(onBack)
  useEffect(() => {
    if (!isActive) return undefined
    const subscription = BackHandler.addEventListener(BACK_EVENT, () => {
      answer()
      return true
    })
    return () => subscription.remove()
  }, [isActive])
}
