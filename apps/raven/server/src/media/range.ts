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
