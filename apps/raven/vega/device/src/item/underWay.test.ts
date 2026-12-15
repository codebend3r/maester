import { mediaItemFor } from '@raven/native/testing'
import { describe, expect, it } from 'bun:test'

import { percentIn, progressIn, timeLeftIn } from '@/item/underWay'

describe('progressIn', () => {
  it('is how far a video stopped part way got', () => {
    expect(progressIn(mediaItemFor({ position: 540, duration: 1200 }))).toBe(0.45)
  })

  it('is nothing for no file, one not started, one watched and one of no known length', () => {
    expect(progressIn(undefined)).toBeNull()
    expect(progressIn(mediaItemFor())).toBeNull()
    expect(progressIn(mediaItemFor({ position: 540, duration: 1200, watched: true }))).toBeNull()
    expect(progressIn(mediaItemFor({ position: 540, duration: null }))).toBeNull()
  })
})

describe('percentIn', () => {
  it('rounds to a whole percentage', () => {
    expect(percentIn(mediaItemFor({ position: 540, duration: 1200 }))).toBe(45)
    expect(percentIn(mediaItemFor({ position: 7, duration: 1200 }))).toBe(1)
  })

  it('is nothing under half a percent, where the video still has a spot', () => {
    const barely = mediaItemFor({ position: 5, duration: 1200 })
    expect(progressIn(barely)).not.toBeNull()
    expect(percentIn(barely)).toBeNull()
  })
})

describe('timeLeftIn', () => {
  it('says what is left as every Raven does', () => {
    expect(timeLeftIn(mediaItemFor({ position: 1661, duration: 3701 }))).toBe('34m left')
    expect(timeLeftIn(mediaItemFor({ position: 60, duration: 4380 }))).toBe('1h 12m left')
    expect(timeLeftIn(mediaItemFor({ position: 1175, duration: 1200 }))).toBe('25s left')
  })

  it('says nothing for a video not started', () => {
    expect(timeLeftIn(mediaItemFor())).toBeNull()
  })

  it('says nothing for a watched video that keeps a saved spot', () => {
    expect(timeLeftIn(mediaItemFor({ position: 540, duration: 1200, watched: true }))).toBeNull()
  })
})
