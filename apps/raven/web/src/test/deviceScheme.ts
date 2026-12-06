import { spyOn } from 'bun:test'
import { THEME_TONES, type ThemeTone } from '@raven/core'
import { LIGHT_SCHEME } from '@/lib/systemTone'

// The way back from the fake now in place, if there is one.
let restore: (() => void) | null = null

// The device answers for itself again.
export const deviceAsItIs = (): void => {
  restore?.()
  restore = null
}

/**
 * The device says it is light, or dark: `all` matches any screen and `not all` none. The real
 * `matchMedia` is read afresh each time, after the last fake is gone, so a fake never calls itself.
 */
export const deviceIs = (tone: ThemeTone): void => {
  deviceAsItIs()
  const real = window.matchMedia.bind(window)
  const media = spyOn(window, 'matchMedia').mockImplementation((query) =>
    real(query === LIGHT_SCHEME && tone === THEME_TONES.light ? 'all' : 'not all'),
  )
  restore = () => media.mockRestore()
}
