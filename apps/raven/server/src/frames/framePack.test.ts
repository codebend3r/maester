import { describe, expect, it } from 'vitest'
import { packFrames, unpackFrames } from '@/frames/framePack'

const FRAMES = new Map([
  [0, Buffer.from('first')],
  [2, Buffer.from('third')],
])

describe('a pack of frames', () => {
  it('gives back each frame by its place, and none for one that could not be made', () => {
    const pack = packFrames({ count: 3, frames: FRAMES })
    expect(unpackFrames({ pack, count: 3 })).toEqual(FRAMES)
  })

  it('is refused when it is cut short, of another count or no pack at all', () => {
    const pack = packFrames({ count: 3, frames: FRAMES })
    expect(unpackFrames({ pack: pack.subarray(0, -1), count: 3 })).toBeNull()
    expect(unpackFrames({ pack, count: 4 })).toBeNull()
    expect(unpackFrames({ pack: Buffer.from('no'), count: 3 })).toBeNull()
    expect(unpackFrames({ pack: Buffer.from('nothing like a pack'), count: 3 })).toBeNull()
  })
})
