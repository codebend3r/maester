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

  it('leaves Home to the system, so Back there closes the app', () => {
    expect(useNavigation.getState().back()).toBe(false)
    expect(useNavigation.getState().stack).toEqual([HOME_SCREEN])
  })
})
