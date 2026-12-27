import { describe, expect, it } from 'bun:test'

import { pictureFrameOf } from '@/layouts/pictureFrame'

const VERTICAL = { width: 1080, height: 1920 }
const IPHONE = { window: { width: 396, height: 852 }, insets: { top: 59, bottom: 34 } }

describe('pictureFrameOf', () => {
  it('raises a vertical video to start right under the island, as wide as the window', () => {
    expect(pictureFrameOf({ ...IPHONE, size: VERTICAL })).toEqual({ top: 59, height: 704 })
  })

  it('gives a video too tall to clear both insets the whole window', () => {
    const small = { window: { width: 375, height: 667 }, insets: { top: 20, bottom: 0 } }
    const tablet = { window: { width: 820, height: 1180 }, insets: { top: 24, bottom: 20 } }
    expect(pictureFrameOf({ ...small, size: VERTICAL })).toBeNull()
    expect(pictureFrameOf({ ...tablet, size: VERTICAL })).toBeNull()
  })

  it('leaves a video wider than it is tall in the middle of the window', () => {
    expect(pictureFrameOf({ ...IPHONE, size: { width: 1920, height: 1080 } })).toBeNull()
  })

  it('gives a vertical video the whole of a window on its side', () => {
    const window = { width: 852, height: 396 }
    expect(pictureFrameOf({ ...IPHONE, window, size: VERTICAL })).toBeNull()
  })

  it('gives a video whose size is not known the whole window', () => {
    expect(pictureFrameOf({ ...IPHONE, size: { width: null, height: null } })).toBeNull()
  })
})
