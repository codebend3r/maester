import { afterEach, beforeEach, describe, expect, it, jest } from 'bun:test'
import { MARKER_KINDS, MARKER_SOURCES, type Marker } from '@raven/core'
import { act, renderHook } from '@testing-library/react'
import {
  WARM_BEFORE_END_S,
  WARM_DELAY_MS,
  type WarmTarget,
  isAtCreditsOf,
  useWarmUp,
} from '@/playback/useWarmUp'

const warming = () => {
  const readied: WarmTarget[] = []
  const warm = async (target: WarmTarget) => {
    readied.push(target)
  }
  return { readied, warm }
}

type HookProps = { target: WarmTarget | null }

const STANDING: HookProps = { target: { mediaId: 7, at: null } }

describe('useWarmUp', () => {
  beforeEach(() => {
    jest.useFakeTimers()
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  it('readies a target once it has stood the delay, and only once', () => {
    const { readied, warm } = warming()
    const target = { mediaId: 7, at: 120 }
    const { rerender } = renderHook(
      ({ target: shown }: HookProps) => useWarmUp({ target: shown, warm }),
      {
        initialProps: { target },
      },
    )
    act(() => jest.advanceTimersByTime(WARM_DELAY_MS - 1))
    expect(readied).toEqual([])
    act(() => jest.advanceTimersByTime(1))
    rerender({ target: { ...target } })
    act(() => jest.advanceTimersByTime(WARM_DELAY_MS * 2))
    expect(readied).toEqual([target])
  })

  it('readies nothing for a target left before the delay, or for none', () => {
    const { readied, warm } = warming()
    const { rerender, unmount } = renderHook(
      ({ target: shown }: HookProps) => useWarmUp({ target: shown, warm }),
      { initialProps: STANDING },
    )
    act(() => jest.advanceTimersByTime(WARM_DELAY_MS / 2))
    rerender({ target: null })
    act(() => jest.advanceTimersByTime(WARM_DELAY_MS))
    rerender({ target: { mediaId: 8, at: null } })
    unmount()
    act(() => jest.advanceTimersByTime(WARM_DELAY_MS))
    expect(readied).toEqual([])
  })
})

describe('isAtCreditsOf', () => {
  it('is at the credits from their start', () => {
    const credits: Marker = {
      kind: MARKER_KINDS.credits,
      start: 2400,
      end: 2520,
      source: MARKER_SOURCES.chapter,
      confidence: 1,
    }
    expect(isAtCreditsOf({ time: 2399, duration: 2600, credits })).toBe(false)
    expect(isAtCreditsOf({ time: 2400, duration: 2600, credits })).toBe(true)
  })

  it('stands in the last minute for credits not known, and never for an unknown length', () => {
    expect(
      isAtCreditsOf({ time: 2600 - WARM_BEFORE_END_S - 1, duration: 2600, credits: null }),
    ).toBe(false)
    expect(isAtCreditsOf({ time: 2600 - WARM_BEFORE_END_S, duration: 2600, credits: null })).toBe(
      true,
    )
    expect(isAtCreditsOf({ time: 9999, duration: null, credits: null })).toBe(false)
  })
})
