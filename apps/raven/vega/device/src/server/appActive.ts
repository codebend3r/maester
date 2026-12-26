import { useSyncExternalStore } from 'react'
import { AppState } from 'react-native'

const APP_STATE_CHANGE = 'change'
const IN_THE_BACKGROUND = 'background'

type Unsubscribe = () => void

const watchAppState = (onChange: () => void): Unsubscribe => {
  const subscription = AppState.addEventListener(APP_STATE_CHANGE, onChange)
  return () => subscription.remove()
}

const isAppActive = (): boolean => AppState.currentState !== IN_THE_BACKGROUND

// Whether Raven is the app on the TV: another app or the Fire TV's own home leaves it running behind them.
export const useIsAppActive = (): boolean => useSyncExternalStore(watchAppState, isAppActive)
