import { afterEach, describe, expect, it, mock, spyOn } from 'bun:test'
import { THEME_TONES } from '@raven/core'
import { renderHook } from '@testing-library/react'
import { LIGHT_SCHEME, followColorScheme, systemTone, useSystemTone } from '@/lib/colorScheme'

type DeviceIsProps = { isLight: boolean }

const deviceIs = ({ isLight }: DeviceIsProps) => {
  const real = window.matchMedia.bind(window)
  return spyOn(window, 'matchMedia').mockImplementation((query) =>
    real(query === LIGHT_SCHEME && isLight ? 'all' : 'not all'),
  )
}

describe('the device colour scheme', () => {
  afterEach(() => {
    mock.restore()
  })

  it('reads light when the device says so, dark otherwise', () => {
    deviceIs({ isLight: true })
    expect(systemTone()).toBe(THEME_TONES.light)
    mock.restore()
    deviceIs({ isLight: false })
    expect(systemTone()).toBe(THEME_TONES.dark)
  })

  it('follows the scheme in a component', () => {
    deviceIs({ isLight: true })
    expect(renderHook(() => useSystemTone()).result.current).toBe(THEME_TONES.light)
  })

  it('stops listening once told to', () => {
    const onChange = mock(() => {})
    const stop = followColorScheme(onChange)
    stop()
    expect(onChange).not.toHaveBeenCalled()
  })
})
