import { describe, expect, it } from 'bun:test'

import { SCREEN_ORIENTATIONS, screenOrientationOf } from '@/player/screenLock'

describe('screenOrientationOf', () => {
  it('stands upright only for a picture taller than it is wide', () => {
    expect(screenOrientationOf({ width: 1080, height: 1920 })).toBe(SCREEN_ORIENTATIONS.upright)
    expect(screenOrientationOf({ width: 1920, height: 1080 })).toBe(SCREEN_ORIENTATIONS.sideways)
    expect(screenOrientationOf({ width: 1080, height: 1080 })).toBe(SCREEN_ORIENTATIONS.sideways)
  })

  it('lies sideways while the size is not known', () => {
    expect(screenOrientationOf({ width: null, height: null })).toBe(SCREEN_ORIENTATIONS.sideways)
  })
})
