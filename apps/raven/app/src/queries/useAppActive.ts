import { deviceActivity } from '@raven/native'
import { useSyncExternalStore } from 'react'

// Whether the app is in front, so what polls the server stops while it is in the background.
export const useAppActive = (): boolean =>
  useSyncExternalStore(deviceActivity.watch, deviceActivity.isForeground)
