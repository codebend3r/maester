import { describe, expect, it } from 'bun:test'

import { APP_SCREENS } from '@/routes'
import { studiosOnTop } from '@/screens/studioWays'

const named = (...names: string[]) => names.map((name) => ({ name }))

describe('studiosOnTop', () => {
  it('counts the studio and the wall under it, down to the page they were opened from', () => {
    expect(studiosOnTop(named('index', APP_SCREENS.studios, APP_SCREENS.studio))).toBe(2)
    expect(studiosOnTop(named('index', 'item/[id]', APP_SCREENS.studio))).toBe(1)
  })

  it('stops at a title opened from a studio, which another studio was opened from', () => {
    expect(
      studiosOnTop(
        named('index', APP_SCREENS.studios, APP_SCREENS.studio, 'item/[id]', APP_SCREENS.studio),
      ),
    ).toBe(1)
  })

  it('has nowhere to go back to when only studios are open', () => {
    expect(studiosOnTop(named(APP_SCREENS.studio))).toBeNull()
    expect(studiosOnTop([])).toBeNull()
  })
})
