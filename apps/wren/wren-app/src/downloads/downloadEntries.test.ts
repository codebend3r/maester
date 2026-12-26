import { describe, expect, it } from 'bun:test'
import { AUDIO_CODECS, AUDIO_PLATFORMS } from '@raven/core'

import { downloadSizeOf } from '@/downloads/downloadEntries'
import { ALBUM, trackFor } from '@/test/downloadEntry'

const FLAC = trackFor({ id: 31, number: 1 })

// An Apple Lossless song, which an iPhone's player decodes and an Android phone's does not.
const ALAC = { ...trackFor({ id: 32, number: 2 }), container: 'm4a', codec: AUDIO_CODECS.alac }

const SIZED_ALBUM = { ...ALBUM, size: 5_000_000 }

// Twenty seconds at 900 kbps, and at the AAC's 256.
const FILE_BYTES = 2_250_000
const AAC_BYTES = 640_000

describe('downloadSizeOf', () => {
  it("says the files' own size where every song downloads as its file", () => {
    const tracks = [FLAC, ALAC]
    expect(
      downloadSizeOf({ album: SIZED_ALBUM, tracks, audioPlatform: AUDIO_PLATFORMS.apple }),
    ).toBe(SIZED_ALBUM.size)
    expect(downloadSizeOf({ album: ALBUM, tracks, audioPlatform: AUDIO_PLATFORMS.apple })).toBe(
      2 * FILE_BYTES,
    )
  })

  it('counts a song that downloads as AAC at the AAC', () => {
    expect(
      downloadSizeOf({
        album: SIZED_ALBUM,
        tracks: [FLAC, ALAC],
        audioPlatform: AUDIO_PLATFORMS.android,
      }),
    ).toBe(FILE_BYTES + AAC_BYTES)
  })
})
