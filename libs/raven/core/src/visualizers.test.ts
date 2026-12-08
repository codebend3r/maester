import { describe, expect, it } from 'bun:test'
import {
  DEFAULT_VISUALIZER,
  VISUALIZERS,
  VISUALIZER_BANDS,
  VISUALIZER_ORDER,
  VISUALIZER_TONES,
  heldPeaksOf,
  isVisualizer,
  nextVisualizerOf,
  swayedLevelsOf,
  visualizerBandHeightOf,
  visualizerShapesOf,
} from '@/visualizers'

const full = (count: number): number[] => Array.from({ length: count }, () => 1)

describe('visualizers', () => {
  it('lists five, the rounded bars first and the default', () => {
    expect(VISUALIZER_ORDER).toHaveLength(5)
    expect(DEFAULT_VISUALIZER).toBe(VISUALIZERS.rounded)
    expect(isVisualizer('dots')).toBe(false)
    expect(isVisualizer(VISUALIZERS.skyline)).toBe(true)
  })

  it('steps through them in order and comes round', () => {
    const walked = VISUALIZER_ORDER.map(nextVisualizerOf)
    expect(walked).toEqual([...VISUALIZER_ORDER.slice(1), VISUALIZERS.rounded])
  })

  it.each(VISUALIZER_ORDER)('%s keeps its shapes inside the band, loud or silent', (visualizer) => {
    const count = VISUALIZER_BANDS[visualizer]
    const loud = visualizerShapesOf({ visualizer, levels: full(count), peaks: full(count) })
    const silent = visualizerShapesOf({ visualizer, levels: [], peaks: [] })
    expect(silent).toHaveLength(loud.length)
    const edges = [...loud, ...silent].flatMap(({ x, y, width, height }) => [
      x,
      y,
      x + width,
      y + height,
    ])
    expect(Math.min(...edges)).toBeGreaterThanOrEqual(-1e-9)
    expect(Math.max(...edges)).toBeLessThanOrEqual(1 + 1e-9)
    // Silence still shows every column.
    expect(silent.every(({ height }) => height > 0)).toBe(true)
  })

  it('draws 16 rounded bars, 28 mirrored, 12 LED columns, 14 capped bars and 45 skyline columns', () => {
    const countOf = (visualizer: (typeof VISUALIZER_ORDER)[number]) =>
      new Set(
        visualizerShapesOf({ visualizer, levels: [], peaks: [] }).map(({ x }) => x.toFixed(6)),
      ).size
    expect(VISUALIZER_ORDER.map(countOf)).toEqual([16, 28, 12, 14, 45])
  })

  it('mirrors the bars about the middle, tallest there', () => {
    const levels = full(VISUALIZER_BANDS.mirrored)
    const bars = visualizerShapesOf({ visualizer: VISUALIZERS.mirrored, levels, peaks: [] })
    const heights = bars.map(({ height }) => height)
    expect(heights).toEqual(heights.toReversed())
    expect(Math.max(...heights)).toBe(heights[13] ?? 0)
    expect(bars.every(({ y, height }) => Math.abs(y + height / 2 - 0.5) < 1e-9)).toBe(true)
  })

  it('lights LED lamps from the foot, green then amber then red, the rest faint', () => {
    const half = Array.from({ length: VISUALIZER_BANDS.led }, () => 0.5)
    const column = visualizerShapesOf({
      visualizer: VISUALIZERS.led,
      levels: half,
      peaks: [],
    }).slice(0, 12)
    expect(column.filter(({ opacity }) => opacity === 1)).toHaveLength(6)
    expect(column[0]?.tone).toBe(VISUALIZER_TONES.lampLow)
    expect(column[7]?.tone).toBe(VISUALIZER_TONES.lampMid)
    expect(column[11]?.tone).toBe(VISUALIZER_TONES.lampHigh)
    // The lowest lamp is the first, at the foot.
    expect(column[0]?.y ?? 0).toBeGreaterThan(column[11]?.y ?? 1)
  })

  it("holds a peak's cap over a bar that has dropped, and lets it drift down", () => {
    const struck = heldPeaksOf({ peaks: [], levels: [1], elapsedMs: 0 })
    const after = heldPeaksOf({ peaks: struck, levels: [0], elapsedMs: 1000 })
    expect(struck[0]).toBe(1)
    expect(after[0] ?? 0).toBeGreaterThan(0.5)
    expect(after[0] ?? 1).toBeLessThan(0.6)
    const [bar, cap] = visualizerShapesOf({
      visualizer: VISUALIZERS.peakHold,
      levels: [0],
      peaks: after,
    })
    expect(cap?.y ?? 1).toBeLessThan(bar?.y ?? 0)
    // It never sinks under the sound.
    const drained = heldPeaksOf({ peaks: [0.1], levels: [0.9], elapsedMs: 5000 })
    expect(drained[0] ?? 0).toBeGreaterThan(0.9)
  })

  it('sways a stand-in for a player with no meter, within range and moving', () => {
    const now = swayedLevelsOf({ count: 16, timeMs: 1000 })
    const later = swayedLevelsOf({ count: 16, timeMs: 1200 })
    expect(now).toHaveLength(16)
    expect([...now, ...later].every((level) => level >= 0 && level <= 1)).toBe(true)
    expect(now).not.toEqual(later)
  })

  it('stands the band over the lower half of a cover, in whole points', () => {
    expect(visualizerBandHeightOf(301)).toBe(151)
  })
})
