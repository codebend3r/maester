import { describe, expect, it } from 'bun:test'

import { EAC3_MAX_CHANNELS, STEREO_CHANNELS, hlsAudioChannels } from '@/contract/streaming'

describe('hlsAudioChannels', () => {
  it('keeps the channels of a track it copies, 7.1 included', () => {
    expect(hlsAudioChannels({ codec: 'eac3', channels: 8 })).toBe(8)
  })

  it('folds a 7.1 track it encodes into E-AC-3 down to 5.1', () => {
    expect(hlsAudioChannels({ codec: 'truehd', channels: 8 })).toBe(EAC3_MAX_CHANNELS)
  })

  it('encodes a track with no count as stereo, and keeps an unknown copied one unknown', () => {
    expect(hlsAudioChannels({ codec: 'dts', channels: null })).toBe(STEREO_CHANNELS)
    expect(hlsAudioChannels({ codec: 'aac', channels: null })).toBeNull()
  })
})
