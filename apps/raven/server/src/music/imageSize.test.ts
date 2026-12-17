import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { imageSizeOf } from '@/music/imageSize'
import { encodeImage } from '@/test/clips'

// A JPEG that opens with a padded marker, an application segment and a restart before its frame header.
const PADDED_JPEG = Buffer.from([
  0xff, 0xd8, 0xff, 0xff, 0xe0, 0x00, 0x04, 0x4a, 0x46, 0xff, 0xd0, 0xff, 0xc2, 0x00, 0x11, 0x08,
  0x02, 0x58, 0x03, 0x20, 0x03,
])

describe('imageSizeOf', () => {
  const state = { root: '' }

  beforeAll(async () => {
    state.root = await mkdtemp(join(tmpdir(), 'raven-image-size-'))
  })

  afterAll(async () => {
    await rm(state.root, { recursive: true, force: true })
  })

  it('reads the size of a JPEG and of a PNG from the bytes each opens with', async () => {
    const jpeg = join(state.root, 'cover.jpg')
    const png = join(state.root, 'cover.png')
    await encodeImage({ path: jpeg, size: '640x480' })
    await encodeImage({ path: png, size: '320x200' })
    expect(imageSizeOf((await readFile(jpeg)).subarray(0, 1024))).toEqual({
      width: 640,
      height: 480,
    })
    expect(imageSizeOf((await readFile(png)).subarray(0, 64))).toEqual({ width: 320, height: 200 })
  })

  it('walks past padding, other segments and bare markers to a progressive frame header', () => {
    expect(imageSizeOf(PADDED_JPEG)).toEqual({ width: 800, height: 600 })
  })

  it('reads nothing from another format, an empty size, or a header that runs past the bytes', () => {
    expect(imageSizeOf(Buffer.from('GIF89a, not a format a cover is made from'))).toBeNull()
    expect(imageSizeOf(Buffer.alloc(0))).toBeNull()
    expect(imageSizeOf(PADDED_JPEG.subarray(0, 14))).toBeNull()
    expect(imageSizeOf(Buffer.from([0xff, 0xd8, 0x00, 0x00, 0, 0, 0, 0, 0, 0, 0, 0]))).toBeNull()
    const empty = Buffer.from(PADDED_JPEG)
    empty.writeUInt16BE(0, 16)
    expect(imageSizeOf(empty)).toBeNull()
    // A JPEG table segment is passed over by its length, never read as a frame.
    const table = Buffer.from([0xff, 0xd8, 0xff, 0xc4, 0x00, 0x02, 0xff, 0xd9, 0, 0, 0, 0, 0, 0])
    expect(imageSizeOf(table)).toBeNull()
    const png = Buffer.alloc(24)
    expect(imageSizeOf(png)).toBeNull()
    expect(imageSizeOf(Buffer.from([0x89, 0x50, 0x4e, 0x47]))).toBeNull()
  })
})
