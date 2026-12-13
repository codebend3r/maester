export type ByteRange = { start: number; end: number }

// The one unit a `Range` header is read in.
export const RANGE_UNITS = { bytes: 'bytes' } as const

// What a range no byte of the file satisfies reads as: a 416.
export const RANGE_OUTCOMES = { unsatisfiable: 'unsatisfiable' } as const

type ParseRangeProps = {
  header: string | undefined
  size: number
}

/**
 * Reads a `Range: bytes=...` header against a file of `size` bytes. null
 * means serve the whole file; 'unsatisfiable' is a 416. Only the first range
 * of a multi-range request is honoured, which is all a video element asks for.
 */
export const parseRange = ({
  header,
  size,
}: ParseRangeProps): ByteRange | typeof RANGE_OUTCOMES.unsatisfiable | null => {
  if (!header) return null
  const match = /^bytes=(\d*)-(\d*)/.exec(header.trim())
  if (!match) return null
  const [, rawStart = '', rawEnd = ''] = match
  if (rawStart === '' && rawEnd === '') return null

  // "bytes=-500" is the last 500 bytes.
  if (rawStart === '') {
    const suffix = Number(rawEnd)
    if (suffix === 0) return RANGE_OUTCOMES.unsatisfiable
    return { start: Math.max(0, size - suffix), end: size - 1 }
  }

  const start = Number(rawStart)
  const end = rawEnd === '' ? size - 1 : Math.min(Number(rawEnd), size - 1)
  if (start >= size || end < start) return RANGE_OUTCOMES.unsatisfiable
  return { start, end }
}

// What names one version of a file: its strong `ETag` and its `Last-Modified`.
export type FileValidators = { etag: string; lastModified: string }

type ValidatorsOfProps = { size: number; mtimeMs: number }

/**
 * A file's validators, from its size and when it last changed. iOS keeps resume data for a cut
 * download only when the response carried one, so a download the system paused carries on from
 * the bytes it has instead of starting over.
 */
export const validatorsOf = ({ size, mtimeMs }: ValidatorsOfProps): FileValidators => ({
  etag: `"${size.toString(16)}-${Math.trunc(mtimeMs).toString(16)}"`,
  lastModified: new Date(mtimeMs).toUTCString(),
})

type RangeAskedProps = {
  range: string | undefined
  ifRange: string | undefined
  validators: FileValidators
}

/**
 * The `Range` header to honour: none when an `If-Range` names another version of the file than
 * the one on disk, so a download resumed across a change gets the whole new file, never a splice.
 */
export const rangeAsked = ({ range, ifRange, validators }: RangeAskedProps): string | undefined => {
  if (ifRange === undefined) return range
  const asked = ifRange.trim()
  return asked === validators.etag || asked === validators.lastModified ? range : undefined
}
