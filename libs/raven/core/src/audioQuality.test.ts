import { describe, expect, it } from 'bun:test'
import {
  AUDIO_CHIP_KINDS,
  AUDIO_CHIP_TONES,
  audioQualityOf,
  qualityChipWordsOf,
  qualityChipsOf,
} from '@/audioQuality'
import type { Track } from '@/contract/music'
import { AUDIO_BITRATES } from '@/contract/streaming'
import { AUDIO_CODECS } from '@/playback'
import { TRACK_STREAM_KINDS } from '@/trackStream'

const AIRBAG: Track = {
  id: 101,
  libraryId: 5,
  albumId: 7,
  title: 'Airbag',
  disc: 1,
  number: 1,
  duration: 284,
  artists: [{ id: 1, name: 'Radiohead' }],
  container: 'flac',
  codec: AUDIO_CODECS.flac,
  bitrate: 912_400,
  sampleRate: 44_100,
  bitDepth: 16,
  isLossless: true,
  mbid: null,
  addedAt: '2026-01-01T00:00:00Z',
  album: { title: 'OK Computer', coverVersion: null },
  gain: { track: null, album: null, trackPeak: null, albumPeak: null },
}

const FILE = { kind: TRACK_STREAM_KINDS.file } as const

describe('audioQualityOf', () => {
  it("says a lossless file's codec, bit depth, sample rate and bitrate", () => {
    expect(audioQualityOf({ track: AIRBAG, stream: FILE })).toEqual({
      format: 'FLAC',
      bitDepth: '16-bit',
      sampleRate: '44.1 kHz',
      bitrate: '912 kbps',
      isDownloaded: false,
    })
  })

  it("says a lossy file's codec and bitrate alone", () => {
    const mp3 = { ...AIRBAG, container: 'mp3', codec: 'mp3', isLossless: false, bitrate: 320_000 }
    expect(audioQualityOf({ track: mp3, stream: FILE })).toEqual({
      format: 'MP3',
      bitDepth: null,
      sampleRate: null,
      bitrate: '320 kbps',
      isDownloaded: false,
    })
  })

  it('names the container and leaves out what the server has not read yet', () => {
    const unread = { ...AIRBAG, codec: null, bitrate: null, sampleRate: null, bitDepth: null }
    expect(audioQualityOf({ track: unread, stream: FILE })).toEqual({
      format: 'FLAC',
      bitDepth: null,
      sampleRate: null,
      bitrate: null,
      isDownloaded: false,
    })
  })

  it('says the transcode that plays, not the file it was made from', () => {
    const stream = { kind: TRACK_STREAM_KINDS.transcode, kbps: AUDIO_BITRATES.standard } as const
    expect(audioQualityOf({ track: AIRBAG, stream })).toEqual({
      format: 'AAC',
      bitDepth: null,
      sampleRate: null,
      bitrate: '256 kbps',
      isDownloaded: false,
    })
  })

  it('says a download at the bitrate it was made at', () => {
    const stream = { kind: TRACK_STREAM_KINDS.download, kbps: AUDIO_BITRATES.high } as const
    expect(audioQualityOf({ track: AIRBAG, stream })).toMatchObject({
      format: 'AAC',
      bitrate: '320 kbps',
      isDownloaded: true,
    })
  })

  it("says a download of the file itself in the file's own quality, never as a transcode", () => {
    const stream = { kind: TRACK_STREAM_KINDS.download, kbps: null } as const
    expect(audioQualityOf({ track: AIRBAG, stream })).toEqual({
      format: 'FLAC',
      bitDepth: '16-bit',
      sampleRate: '44.1 kHz',
      bitrate: '912 kbps',
      isDownloaded: true,
    })
  })
})

describe('audioQualityOf, naming the format', () => {
  const formatOf = (track: Track) => audioQualityOf({ track, stream: FILE }).format

  it('says WAV or AIFF for PCM, whatever its layout', () => {
    expect(formatOf({ ...AIRBAG, container: 'wav', codec: 'pcm_s24le', bitDepth: 24 })).toBe('WAV')
    expect(formatOf({ ...AIRBAG, container: 'aiff', codec: 'pcm_s16le' })).toBe('AIFF')
  })

  it('says DSD for any DSD layout, and any other codec in capitals', () => {
    expect(formatOf({ ...AIRBAG, container: 'dsf', codec: 'dsd_lsbf', bitDepth: 1 })).toBe('DSD')
    expect(formatOf({ ...AIRBAG, container: 'm4a', codec: AUDIO_CODECS.alac })).toBe('ALAC')
    expect(formatOf({ ...AIRBAG, container: 'wv', codec: 'wavpack' })).toBe('WAVPACK')
  })
})

describe('qualityChipsOf', () => {
  it('is the format, then the bit depth when the file has one, each in its colour', () => {
    expect(qualityChipsOf(audioQualityOf({ track: AIRBAG, stream: FILE }))).toEqual([
      { kind: AUDIO_CHIP_KINDS.format, text: 'FLAC', tone: AUDIO_CHIP_TONES.flac },
      { kind: AUDIO_CHIP_KINDS.bitDepth, text: '16-bit', tone: AUDIO_CHIP_TONES.bits16 },
    ])
    const stream = { kind: TRACK_STREAM_KINDS.transcode, kbps: AUDIO_BITRATES.standard } as const
    expect(qualityChipsOf(audioQualityOf({ track: AIRBAG, stream }))).toEqual([
      { kind: AUDIO_CHIP_KINDS.format, text: 'AAC', tone: AUDIO_CHIP_TONES.aac },
    ])
  })

  it('gives each of the commonest five formats and bit depths a colour of its own', () => {
    const tonesOf = (track: Track) =>
      qualityChipsOf(audioQualityOf({ track, stream: FILE })).map((chip) => chip.tone)
    expect(tonesOf({ ...AIRBAG, container: 'wav', codec: 'pcm_s32le', bitDepth: 32 })).toEqual([
      AUDIO_CHIP_TONES.wav,
      AUDIO_CHIP_TONES.bits32,
    ])
    expect(
      tonesOf({ ...AIRBAG, container: 'm4a', codec: AUDIO_CODECS.alac, bitDepth: 24 }),
    ).toEqual([AUDIO_CHIP_TONES.alac, AUDIO_CHIP_TONES.bits24])
    expect(tonesOf({ ...AIRBAG, container: 'wav', codec: 'pcm_u8', bitDepth: 8 })).toEqual([
      AUDIO_CHIP_TONES.wav,
      AUDIO_CHIP_TONES.bits8,
    ])
    expect(tonesOf({ ...AIRBAG, container: 'dsf', codec: 'dsd_lsbf', bitDepth: 1 })).toEqual([
      AUDIO_CHIP_TONES.plain,
      AUDIO_CHIP_TONES.bits1,
    ])
    expect(
      tonesOf({ ...AIRBAG, container: 'mp3', codec: AUDIO_CODECS.mp3, isLossless: false }),
    ).toEqual([AUDIO_CHIP_TONES.mp3])
  })

  it('leaves a format or a bit depth outside those plain', () => {
    const opus = { ...AIRBAG, container: 'opus', codec: AUDIO_CODECS.opus, isLossless: false }
    expect(qualityChipsOf(audioQualityOf({ track: opus, stream: FILE }))).toEqual([
      { kind: AUDIO_CHIP_KINDS.format, text: 'OPUS', tone: AUDIO_CHIP_TONES.plain },
    ])
    const twenty = { ...AIRBAG, bitDepth: 20 }
    expect(qualityChipsOf(audioQualityOf({ track: twenty, stream: FILE }))[1]?.tone).toBe(
      AUDIO_CHIP_TONES.plain,
    )
  })
})

describe('qualityChipWordsOf', () => {
  it("is the chips' words in order", () => {
    expect(qualityChipWordsOf(audioQualityOf({ track: AIRBAG, stream: FILE }))).toEqual([
      'FLAC',
      '16-bit',
    ])
  })
})
