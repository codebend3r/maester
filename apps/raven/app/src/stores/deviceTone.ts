import { THEME_TONES, type ThemeTone } from '@raven/core'
import { create } from 'zustand'

type DeviceTone = {
  /**
   * Whether the device is light or dark, as the system last said while raven left its look to
   * the device; dark until it has said.
   */
  tone: ThemeTone
  /**
   * Whether raven has set the system's look to its one theme's tone, so what the system says
   * now is that tone and not the device's, and is not noted.
   */
  isLookForced: boolean
}

// What the system says of the device's scheme. `followDeviceTone` and `followSystemLook` (`src/theme/systemLook.ts`) keep it.
export const useDeviceTone = create<DeviceTone>()(() => ({
  tone: THEME_TONES.dark,
  isLookForced: false,
}))
