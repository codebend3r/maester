// A picture's size in pixels.
export type ImageSize = { width: number; height: number }

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const

// Where a PNG's first chunk, always IHDR, keeps the width; the height follows it.
const PNG_WIDTH_AT = 16
const PNG_HEADER_LENGTH = 24

const JPEG_MARKERS = {
  prefix: 0xff,
  startOfImage: 0xd8,
  // The start-of-frame markers run from here to `lastFrame`, but for the three below.
  firstFrame: 0xc0,
  lastFrame: 0xcf,
  huffmanTable: 0xc4,
  jpegExtension: 0xc8,
  arithmeticCoding: 0xcc,
  // Markers with no length after them: the restarts and the image's start and end.
  firstBare: 0xd0,
  lastBare: 0xd9,
  temporary: 0x01,
} as const

const NOT_FRAMES: ReadonlySet<number> = new Set([
  JPEG_MARKERS.huffmanTable,
  JPEG_MARKERS.jpegExtension,
  JPEG_MARKERS.arithmeticCoding,
])

const isFrame = (marker: number): boolean =>
  marker >= JPEG_MARKERS.firstFrame && marker <= JPEG_MARKERS.lastFrame && !NOT_FRAMES.has(marker)

const isBare = (marker: number): boolean =>
  marker === JPEG_MARKERS.temporary ||
  (marker >= JPEG_MARKERS.firstBare && marker <= JPEG_MARKERS.lastBare)

// A frame header after its marker: two bytes of length, one of precision, then the height and the width.
const FRAME_HEIGHT_AT = 5
const FRAME_WIDTH_AT = 7
const FRAME_LENGTH = 9

const sizeOf = ({ width, height }: ImageSize): ImageSize | null =>
  width > 0 && height > 0 ? { width, height } : null

const pngSize = (bytes: Buffer): ImageSize | null => {
  if (bytes.length < PNG_HEADER_LENGTH) return null
  if (!PNG_SIGNATURE.every((byte, at) => bytes[at] === byte)) return null
  return sizeOf({
    width: bytes.readUInt32BE(PNG_WIDTH_AT),
    height: bytes.readUInt32BE(PNG_WIDTH_AT + 4),
  })
}

type JpegSizeProps = { bytes: Buffer; at: number }

// Walks a JPEG's segments from `at` to its frame header; null when the bytes end before one.
const jpegSize = ({ bytes, at }: JpegSizeProps): ImageSize | null => {
  if (at + FRAME_LENGTH > bytes.length || bytes[at] !== JPEG_MARKERS.prefix) return null
  const marker = bytes.readUInt8(at + 1)
  // A marker may be padded with any number of prefix bytes.
  if (marker === JPEG_MARKERS.prefix) return jpegSize({ bytes, at: at + 1 })
  if (isFrame(marker)) {
    return sizeOf({
      width: bytes.readUInt16BE(at + FRAME_WIDTH_AT),
      height: bytes.readUInt16BE(at + FRAME_HEIGHT_AT),
    })
  }
  if (isBare(marker)) return jpegSize({ bytes, at: at + 2 })
  return jpegSize({ bytes, at: at + 2 + bytes.readUInt16BE(at + 2) })
}

/**
 * The size of a JPEG or PNG from the bytes it opens with, so a picture on
 * another server is measured by its header alone and never downloaded
 * whole. Null for another format, or when the header runs past the bytes
 * given, as a JPEG's can behind a large colour profile.
 */
export const imageSizeOf = (bytes: Buffer): ImageSize | null => {
  const isJpeg =
    bytes.length > 2 && bytes[0] === JPEG_MARKERS.prefix && bytes[1] === JPEG_MARKERS.startOfImage
  return isJpeg ? jpegSize({ bytes, at: 2 }) : pngSize(bytes)
}
