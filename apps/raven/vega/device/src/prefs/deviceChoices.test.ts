import { describe, expect, it } from 'bun:test'

import { DEFAULT_DEVICE_CHOICES, deviceChoicesOf } from '@/prefs/deviceChoices'

describe('deviceChoicesOf', () => {
  it('keeps what was saved', () => {
    const saved = { shouldPreferDirectPlay: true, isTranscodeAllowed: false }
    expect(deviceChoicesOf(saved)).toEqual(saved)
  })

  it('takes the default for anything missing, broken or not its own', () => {
    expect(deviceChoicesOf(null)).toEqual(DEFAULT_DEVICE_CHOICES)
    expect(deviceChoicesOf({ isTranscodeAllowed: 'no', theme: 'night' })).toEqual(
      DEFAULT_DEVICE_CHOICES,
    )
  })
})
