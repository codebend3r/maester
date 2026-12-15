// The one unit a `Range` header is read in.
export const RANGE_UNITS = { bytes: 'bytes' } as const

// What a `Range` header asks of a file: all of it, one span of it, or nothing it holds (a 416).
export const RANGE_KINDS = {
  whole: 'whole',
  range: 'range',
  unsatisfiable: 'unsatisfiable',
} as const

export type ByteRange =
  | { kind: typeof RANGE_KINDS.whole }
  | { kind: typeof RANGE_KINDS.range; start: number; end: number }
  | { kind: typeof RANGE_KINDS.unsatisfiable }

const WHOLE = { kind: RANGE_KINDS.whole } as const satisfies ByteRange
const UNSATISFIABLE = { kind: RANGE_KINDS.unsatisfiable } as const satisfies ByteRange
const BYTE_RANGE = new RegExp(`^${RANGE_UNITS.bytes}=(\\d*)-(\\d*)`)

type ParseRangeProps = {
  header: string | null | undefined
  size: number
}

/**
 * Reads a `Range: bytes=...` header against a file of `size` bytes. Only the first range of a
 * multi-range request is honoured, which is all a video element asks for; a header that is not a
 * byte range at all asks for the whole file.
 */
export const parseRange = ({ header, size }: ParseRangeProps): ByteRange => {
  if (!header) return WHOLE
  const match = BYTE_RANGE.exec(header.trim())
  if (!match) return WHOLE
  const [, rawStart = '', rawEnd = ''] = match
  if (rawStart === '' && rawEnd === '') return WHOLE

  // "bytes=-500" is the last 500 bytes; an empty file has none to give.
  if (rawStart === '') {
    const suffix = Number(rawEnd)
    if (suffix === 0 || size === 0) return UNSATISFIABLE
    return { kind: RANGE_KINDS.range, start: Math.max(0, size - suffix), end: size - 1 }
  }

  const start = Number(rawStart)
  const end = rawEnd === '' ? size - 1 : Math.min(Number(rawEnd), size - 1)
  if (start >= size || end < start) return UNSATISFIABLE
  return { kind: RANGE_KINDS.range, start, end }
}
