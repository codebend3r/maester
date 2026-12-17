import { ALBUM_COVER_KINDS, type AlbumCoverKind } from '@raven/core'

// What the automatic pick weighs of a cover an album could wear.
export type RankedCover = {
  kind: AlbumCoverKind
  // The picture's size in pixels; null when it could not be read, which counts as no pixels.
  width: number | null
  height: number | null
  isClean: boolean
}

// Which cover wins between two of the same size: the folder's picture, the matched release's, the files' own, then another release's.
const KIND_ORDER: readonly AlbumCoverKind[] = [
  ALBUM_COVER_KINDS.folder,
  ALBUM_COVER_KINDS.release,
  ALBUM_COVER_KINDS.embedded,
  ALBUM_COVER_KINDS.otherRelease,
]

// A cover's size as text, `<width>x<height>`, an unread side as 0.
export const sizeKeyOf = ({ width, height }: RankedCover): string => `${width ?? 0}x${height ?? 0}`

const pixelsOf = ({ width, height }: RankedCover): number => (width ?? 0) * (height ?? 0)

/**
 * The best cover among `candidates`: of the clean ones, the one with the
 * most pixels. Between two of the same size the folder's picture wins,
 * then the matched release's, then one embedded in the files, then another
 * release's; between two of the same kind, the one listed first. Null when
 * none is clean.
 */
export const bestCoverOf = <T extends RankedCover>(candidates: readonly T[]): T | null =>
  candidates
    .filter((candidate) => candidate.isClean)
    .toSorted(
      (a, b) =>
        pixelsOf(b) - pixelsOf(a) || KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind),
    )[0] ?? null
