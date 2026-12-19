import { afterEach, describe, expect, it } from 'bun:test'
import { DEFAULT_PLAYBACK_SETTINGS, PLAYBACK_MODES, VIDEO_QUALITIES } from '@raven/core'
import { firstRenditionOf, ladderBasisOf } from '@/player/firstRendition'
import { resetBrowserSupport, setBrowserSupport, setStreamSupport } from '@/test/canPlay'
import { mediaItem } from '@/test/fixtures'

// A browser that plays no file as it is but streams any conversion.
const convertingOnly = () => {
  setBrowserSupport(() => false)
  setStreamSupport(() => true)
}

const basisFor = (videoQuality: (typeof VIDEO_QUALITIES)[keyof typeof VIDEO_QUALITIES]) =>
  ladderBasisOf({
    media: mediaItem(),
    policy: DEFAULT_PLAYBACK_SETTINGS,
    isDefaultAudio: true,
    videoQuality,
  })

describe('firstRenditionOf', () => {
  afterEach(() => {
    resetBrowserSupport()
  })

  it('plays a file the browser plays as it is, burning nothing it cannot convert', () => {
    expect(firstRenditionOf({ basis: basisFor(VIDEO_QUALITIES.highest), burn: '3' })).toEqual({
      mode: PLAYBACK_MODES.direct,
      quality: null,
      burn: null,
    })
  })

  it('converts a file the browser cannot play', () => {
    convertingOnly()
    const rendition = firstRenditionOf({ basis: basisFor(VIDEO_QUALITIES.highest), burn: null })
    expect(rendition?.mode).not.toBe(PLAYBACK_MODES.direct)
  })

  it('converts to the smaller size this device prefers', () => {
    convertingOnly()
    expect(firstRenditionOf({ basis: basisFor(VIDEO_QUALITIES.p720), burn: null })).toEqual({
      mode: PLAYBACK_MODES.transcode,
      quality: expect.anything(),
      burn: null,
    })
  })

  it('burns a picture subtitle in with a transcode', () => {
    convertingOnly()
    const rendition = firstRenditionOf({ basis: basisFor(VIDEO_QUALITIES.highest), burn: '3' })
    expect(rendition).toEqual({ mode: PLAYBACK_MODES.transcode, quality: null, burn: '3' })
  })
})
