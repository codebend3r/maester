import { afterEach, beforeEach, describe, expect, it, jest, spyOn } from 'bun:test'
import {
  VISUALIZERS,
  VISUALIZER_BANDS,
  VISUALIZER_ORDER,
  type Visualizer,
  restShapesOf,
  visualizerShapesOf,
} from '@raven/core'
import { act, cleanup, render } from '@testing-library/react'
import {
  SoundVisualizer,
  VISUALIZER_MARK,
  type VisualizerClasses,
} from '@/components/SoundVisualizer/SoundVisualizer'
import { LESS_MOTION } from '@/lib/lessMotion'
import { type SoundLevels, useSoundMeter } from '@/stores/soundMeter'

const CLASSES: VisualizerClasses = {
  accent: 'accent',
  light: 'light',
  lampLow: 'lampLow',
  lampMid: 'lampMid',
  lampHigh: 'lampHigh',
  skylineFoot: 'skylineFoot',
  skylineTop: 'skylineTop',
  fade: 'fade',
  veil: 'veil',
  plate: 'plate',
}

// The frames asked for and not yet drawn, run one at a time by `nextFrame`.
const frames: FrameRequestCallback[] = []

const nextFrame = (now: number) => act(() => frames.shift()?.(now))

const heightsOf = (container: HTMLElement): string[] =>
  Array.from(container.querySelectorAll('g > rect')).map(
    (rect) => rect.getAttribute('height') ?? '',
  )

const restHeightsOf = (visualizer: Visualizer): string[] =>
  restShapesOf(visualizer).map(({ height }) => String(height))

describe('SoundVisualizer', () => {
  beforeEach(() => {
    frames.length = 0
    spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      frames.push(callback)
      return frames.length
    })
    spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {
      frames.length = 0
    })
  })

  afterEach(() => {
    cleanup()
    jest.restoreAllMocks()
    useSoundMeter.setState({ levels: null })
  })

  it.each(VISUALIZER_ORDER)(
    'draws %s at rest, hidden from a screen reader, while nothing measures the sound',
    (visualizer) => {
      const { container } = render(
        <SoundVisualizer classes={CLASSES} isPlaying visualizer={visualizer} />,
      )
      const drawing = container.querySelector(`[${VISUALIZER_MARK}="${visualizer}"]`)
      expect(drawing?.getAttribute('aria-hidden')).toBe('true')
      expect(heightsOf(container)).toEqual(restHeightsOf(visualizer))
      expect(frames).toHaveLength(0)
    },
  )

  it('moves every shape with the sound on each frame while the track plays', () => {
    const reads: number[] = []
    const levels: SoundLevels = ({ count }) => {
      reads.push(count)
      return Array.from({ length: count }, () => 1)
    }
    useSoundMeter.getState().claim(levels)
    const { container } = render(
      <SoundVisualizer classes={CLASSES} isPlaying visualizer={VISUALIZERS.rounded} />,
    )
    nextFrame(0)
    const count = VISUALIZER_BANDS.rounded
    const loud = Array.from({ length: count }, () => 1)
    expect(reads).toEqual([count])
    expect(heightsOf(container)).toEqual(
      visualizerShapesOf({ visualizer: VISUALIZERS.rounded, levels: loud, peaks: loud }).map(
        ({ height }) => String(height),
      ),
    )
    nextFrame(16)
    expect(reads).toEqual([count, count])
  })

  it('holds where it was on a pause, and reads nothing more', () => {
    const levels: SoundLevels = ({ count }) => Array.from({ length: count }, () => 1)
    useSoundMeter.getState().claim(levels)
    const { container, rerender } = render(
      <SoundVisualizer classes={CLASSES} isPlaying visualizer={VISUALIZERS.skyline} />,
    )
    nextFrame(0)
    const playing = heightsOf(container)
    rerender(
      <SoundVisualizer classes={CLASSES} isPlaying={false} visualizer={VISUALIZERS.skyline} />,
    )
    expect(frames).toHaveLength(0)
    expect(heightsOf(container)).toEqual(playing)
  })

  it("lets a peak's cap drift down after the sound has dropped", () => {
    const sound = { level: 1 }
    const levels: SoundLevels = ({ count }) => Array.from({ length: count }, () => sound.level)
    useSoundMeter.getState().claim(levels)
    const { container } = render(
      <SoundVisualizer classes={CLASSES} isPlaying visualizer={VISUALIZERS.peakHold} />,
    )
    const capOf = () => Number(container.querySelectorAll('g > rect')[1]?.getAttribute('y'))
    const barOf = () => Number(container.querySelectorAll('g > rect')[0]?.getAttribute('y'))
    nextFrame(0)
    const struck = capOf()
    sound.level = 0
    nextFrame(500)
    expect(capOf()).toBeGreaterThan(struck)
    expect(capOf()).toBeLessThan(barOf())
  })

  it('stands still for a viewer who asks for less motion', () => {
    const real = window.matchMedia.bind(window)
    spyOn(window, 'matchMedia').mockImplementation((query) =>
      real(query === LESS_MOTION ? 'all' : 'not all'),
    )
    useSoundMeter.getState().claim(({ count }) => Array.from({ length: count }, () => 1))
    const { container } = render(
      <SoundVisualizer classes={CLASSES} isPlaying visualizer={VISUALIZERS.led} />,
    )
    expect(frames).toHaveLength(0)
    expect(heightsOf(container)).toEqual(restHeightsOf(VISUALIZERS.led))
  })
})
