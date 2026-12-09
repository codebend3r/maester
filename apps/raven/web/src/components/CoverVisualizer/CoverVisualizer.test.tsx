import { VISUALIZERS, VISUALIZER_ORDER } from '@raven/core'
import { VISUALIZER_MARK } from '@raven/ui'
import { afterEach, describe, expect, it } from 'bun:test'
import { cleanup, render } from '@testing-library/react'
import { CoverVisualizer } from '@/components/CoverVisualizer/CoverVisualizer'
import styles from '@/components/CoverVisualizer/CoverVisualizer.module.scss'

const bandOf = (container: HTMLElement): Element => {
  const band = container.querySelector(`[${VISUALIZER_MARK}]`)
  if (band === null) throw new Error('No equalizer was drawn')
  return band
}

describe('CoverVisualizer', () => {
  afterEach(cleanup)

  it.each(VISUALIZER_ORDER)('draws %s as the band over a cover', (visualizer) => {
    const { container } = render(<CoverVisualizer visualizer={visualizer} isPlaying={false} />)
    const band = bandOf(container)
    expect(band.getAttribute(VISUALIZER_MARK)).toBe(visualizer)
    expect(band).toHaveClass(styles.band ?? '')
    expect(band).toHaveAttribute('aria-hidden', 'true')
  })

  it.each([
    [VISUALIZERS.rounded, styles.fade],
    [VISUALIZERS.mirrored, styles.veil],
    [VISUALIZERS.led, styles.plate],
    [VISUALIZERS.peakHold, styles.fade],
  ])('stands %s on its own shade', (visualizer, shade) => {
    const { container } = render(<CoverVisualizer visualizer={visualizer} isPlaying={false} />)
    expect(bandOf(container)).toHaveClass(shade ?? '')
  })

  it('stands the skyline on no shade, and takes the class of the cover that lays it out', () => {
    const { container } = render(
      <CoverVisualizer visualizer={VISUALIZERS.skyline} isPlaying={false} className="laid" />,
    )
    const band = bandOf(container)
    expect(band).toHaveClass('laid')
    ;[styles.fade, styles.veil, styles.plate].forEach((shade) =>
      expect(band).not.toHaveClass(shade ?? ''),
    )
  })

  it('paints the accent bars and the light caps from its own classes', () => {
    const { container } = render(
      <CoverVisualizer visualizer={VISUALIZERS.peakHold} isPlaying={false} />,
    )
    const classes = Array.from(bandOf(container).querySelectorAll('g > rect')).map((rect) =>
      rect.getAttribute('class'),
    )
    expect(new Set(classes)).toEqual(new Set([styles.accent, styles.light]))
  })
})
