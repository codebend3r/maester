import { isNumber, listOf } from '@raven/core'

// How many bytes at the start of a pack hold the length of its list of sizes.
const LENGTH_BYTES = 4

const isSizes = listOf(isNumber)

type PackFramesProps = { count: number; frames: ReadonlyMap<number, Buffer> }

/**
 * A video's frames as one file, so a film is one entry in its cache rather than 240: the length
 * of a JSON list of each frame's size, 0 for one that could not be made, then that list, then
 * the pictures end to end.
 */
export const packFrames = ({ count, frames }: PackFramesProps): Buffer => {
  const pictures = Array.from({ length: count }, (_, index) => frames.get(index) ?? Buffer.alloc(0))
  const sizes = Buffer.from(JSON.stringify(pictures.map((picture) => picture.length)))
  const length = Buffer.alloc(LENGTH_BYTES)
  length.writeUInt32LE(sizes.length)
  return Buffer.concat([length, sizes, ...pictures])
}

// The size of each picture in a pack, and where the first one starts.
type PackHead = { sizes: number[]; start: number }

const headOf = (pack: Buffer): PackHead => {
  const start = LENGTH_BYTES + pack.readUInt32LE()
  const sizes: unknown = JSON.parse(pack.subarray(LENGTH_BYTES, start).toString())
  if (!isSizes(sizes)) throw new Error('Not a pack of frames')
  return { sizes, start }
}

type UnpackFramesProps = { pack: Buffer; count: number }

// The frames of a pack by their place, or null when it is not a whole pack of `count` of them.
export const unpackFrames = ({ pack, count }: UnpackFramesProps): Map<number, Buffer> | null => {
  try {
    const { sizes, start } = headOf(pack)
    const ends = sizes.reduce<number[]>(
      (before, size) => [...before, (before.at(-1) ?? start) + size],
      [],
    )
    if (sizes.length !== count || (ends.at(-1) ?? start) !== pack.length) return null
    const pictures = ends.map((end, index) => pack.subarray(end - (sizes[index] ?? 0), end))
    return new Map(Array.from(pictures.entries()).filter(([, picture]) => picture.length > 0))
  } catch {
    return null
  }
}
