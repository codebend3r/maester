import { beforeEach, describe, expect, it } from 'bun:test'

import { topOf, useNavigation } from '@/navigation/navigation'
import { HOME_SCREEN, SCREEN_KINDS } from '@/navigation/screens'

describe('useNavigation', () => {
  beforeEach(() => useNavigation.setState({ stack: [HOME_SCREEN] }))

  it('opens a screen on top and goes back to the one below', () => {
    useNavigation.getState().open({ kind: SCREEN_KINDS.item, itemId: 7 })
    expect(topOf(useNavigation.getState().stack)).toEqual({ kind: SCREEN_KINDS.item, itemId: 7 })
    expect(useNavigation.getState().back()).toBe(true)
    expect(topOf(useNavigation.getState().stack)).toEqual(HOME_SCREEN)
  })

  it('swaps the screen on show, so Back goes to the one below it', () => {
    useNavigation.getState().open({ kind: SCREEN_KINDS.item, itemId: 7 })
    useNavigation.getState().replace({ kind: SCREEN_KINDS.item, itemId: 8 })
    expect(useNavigation.getState().stack).toEqual([
      HOME_SCREEN,
      { kind: SCREEN_KINDS.item, itemId: 8 },
    ])
  })

  it('starts over on Home alone for the next account', () => {
    useNavigation.getState().open({ kind: SCREEN_KINDS.item, itemId: 7 })
    useNavigation.getState().restart()
    expect(useNavigation.getState().stack).toEqual([HOME_SCREEN])
  })

  it('leaves Home to the system, so Back there closes the app', () => {
    expect(useNavigation.getState().back()).toBe(false)
    expect(useNavigation.getState().stack).toEqual([HOME_SCREEN])
  })
})
