import { describe, expect, it } from 'bun:test'
import { resampleSpectrum } from '@/music/soundSpectrum'

describe('resampleSpectrum', () => {
  it('keeps bass and treble in separate bands without dropping a peak', () => {
    expect(resampleSpectrum({ spectrum: [0.2, 0.1, 0.8, 0.4], count: 2 })).toEqual([0.2, 0.8])
  })

  it('supports shapes with more samples than the source, and silence with no samples', () => {
    expect(resampleSpectrum({ spectrum: [0.2, 0.8], count: 4 })).toEqual([0.2, 0.2, 0.8, 0.8])
    expect(resampleSpectrum({ spectrum: [], count: 3 })).toEqual([0, 0, 0])
  })
})
