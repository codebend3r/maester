import { isBoolean, isRecord } from '@raven/core'

// How this TV lets its videos be sent, beside the player's own preferences.
export type DeviceChoices = {
  // Whether a file this TV may refuse (a maybe in its play table) is tried as it is first.
  shouldPreferDirectPlay: boolean
  // Whether the server may re-encode a file for this TV; off, it only repackages one.
  isTranscodeAllowed: boolean
}

/**
 * A fresh install's choices. A maybe is not tried first, unlike on Raven's other devices: AC-3
 * stalls on Vega's virtual device with no error for the player to step down on, and no stick has
 * confirmed it yet.
 */
export const DEFAULT_DEVICE_CHOICES: DeviceChoices = {
  shouldPreferDirectPlay: false,
  isTranscodeAllowed: true,
}

// What was read back, each choice kept only where it is one, the default otherwise.
export const deviceChoicesOf = (saved: unknown): DeviceChoices => {
  const kept = isRecord(saved) ? saved : {}
  return {
    shouldPreferDirectPlay: isBoolean(kept.shouldPreferDirectPlay)
      ? kept.shouldPreferDirectPlay
      : DEFAULT_DEVICE_CHOICES.shouldPreferDirectPlay,
    isTranscodeAllowed: isBoolean(kept.isTranscodeAllowed)
      ? kept.isTranscodeAllowed
      : DEFAULT_DEVICE_CHOICES.isTranscodeAllowed,
  }
}
