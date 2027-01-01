import { settle } from '@raven/native/account'
import { configureStorage, usePlayerPrefs } from '@raven/ui/settings'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'

import type { PlaybackPrefs } from '@/playback/plan'
import { DEFAULT_DEVICE_CHOICES, type DeviceChoices, deviceChoicesOf } from '@/prefs/deviceChoices'
import { deviceStorage } from '@/storage/deviceStorage'

// The key the choices are stored under, the device app's own.
const DEVICE_CHOICES_KEY = 'raven-app-prefs'

type DeviceChoicesState = DeviceChoices & {
  // Changes any of the choices and keeps them on this TV.
  change: (change: Partial<DeviceChoices>) => void
}

// How this TV lets its videos be sent, kept across launches as the player's own preferences are.
export const useDeviceChoices = create<DeviceChoicesState>()(
  persist((set) => ({ ...DEFAULT_DEVICE_CHOICES, change: (change) => set(change) }), {
    name: DEVICE_CHOICES_KEY,
    storage: createJSONStorage(() => deviceStorage),
    skipHydration: true,
    partialize: ({ shouldPreferDirectPlay, isTranscodeAllowed }) => ({
      shouldPreferDirectPlay,
      isTranscodeAllowed,
    }),
    merge: (saved, current) => ({ ...current, ...deviceChoicesOf(saved) }),
  }),
)

type PrefsLoad = { isLoaded: boolean }

// Whether this TV's preferences have been read, before which no video may start by them.
export const usePrefsLoad = create<PrefsLoad>(() => ({ isLoaded: false }))

const readPrefs = async (): Promise<void> => {
  await Promise.all([
    configureStorage({ storage: deviceStorage }),
    useDeviceChoices.persist.rehydrate(),
  ])
}

// Reads this TV's preferences. Ones that cannot be read are as good as none: the defaults stand.
export const loadPrefs = async (): Promise<void> => {
  await settle({ work: readPrefs(), fallback: undefined })
  usePrefsLoad.setState({ isLoaded: true })
}

// What this TV's Settings say of how a video may play, as its plan reads them.
export const usePlaybackPrefs = (): PlaybackPrefs => {
  const videoQuality = usePlayerPrefs((prefs) => prefs.videoQuality)
  const shouldPreferDirectPlay = useDeviceChoices((choices) => choices.shouldPreferDirectPlay)
  const isTranscodeAllowed = useDeviceChoices((choices) => choices.isTranscodeAllowed)
  return { videoQuality, shouldPreferDirectPlay, isTranscodeAllowed }
}
