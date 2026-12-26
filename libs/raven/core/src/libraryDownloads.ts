import { RESOLUTIONS, type Resolution } from '@/media'
import { sortTitle } from '@/naming/titles'
import { type Infer, oneOf } from '@/schema'

/**
 * What a library's Downloads page sorts its titles on, on every app: when each was last
 * downloaded, its name, or the room it takes.
 */
export const LIBRARY_DOWNLOADS_SORTS = {
  newest: 'newest',
  title: 'title',
  size: 'size',
} as const

export const isLibraryDownloadsSort = oneOf(Object.values(LIBRARY_DOWNLOADS_SORTS))

export type LibraryDownloadsSort = Infer<typeof isLibraryDownloadsSort>

export const LIBRARY_DOWNLOADS_SORT_LABELS = {
  [LIBRARY_DOWNLOADS_SORTS.newest]: 'Newest download',
  [LIBRARY_DOWNLOADS_SORTS.title]: 'Title',
  [LIBRARY_DOWNLOADS_SORTS.size]: 'Size',
} as const satisfies Record<LibraryDownloadsSort, string>

// What the sorts read of a title's downloads together: a season's, an album's or a movie's one.
export type DownloadedTitle = {
  title: string
  // Every file's bytes, added up.
  size: number
  // When the last of its files was asked for, in milliseconds since the epoch.
  newestAt: number
}

type CompareProps = { left: DownloadedTitle; right: DownloadedTitle }

const byTitle = ({ left, right }: CompareProps): number =>
  sortTitle(left.title).localeCompare(sortTitle(right.title), undefined, { numeric: true })

const COMPARE = {
  [LIBRARY_DOWNLOADS_SORTS.newest]: ({ left, right }) => right.newestAt - left.newestAt,
  [LIBRARY_DOWNLOADS_SORTS.title]: byTitle,
  [LIBRARY_DOWNLOADS_SORTS.size]: ({ left, right }) => right.size - left.size,
} as const satisfies Record<LibraryDownloadsSort, (props: CompareProps) => number>

type SortDownloadedTitlesProps<T> = {
  titles: readonly T[]
  sort: LibraryDownloadsSort
  // Reads the sorts' facts off one of `titles`.
  factsOf: (title: T) => DownloadedTitle
}

// The titles in a library's Downloads order: the newest, the first by name or the largest first, ties by name.
export const sortDownloadedTitles = <T>({
  titles,
  sort,
  factsOf,
}: SortDownloadedTitlesProps<T>): T[] =>
  titles
    .map((title) => ({ title, facts: factsOf(title) }))
    .toSorted((a, b) => {
      const pair = { left: a.facts, right: b.facts }
      return COMPARE[sort](pair) || byTitle(pair)
    })
    .map(({ title }) => title)

/**
 * The least a frame of each resolution holds, the most first. A download keeps how many pixels
 * its frame has and not its sides, and a wide film's frame is shorter: 3840 by 1600 is 4K.
 */
const LEAST_PIXELS = [
  { resolution: RESOLUTIONS.uhd8k, pixels: 16_000_000 },
  { resolution: RESOLUTIONS.uhd, pixels: 5_000_000 },
  { resolution: RESOLUTIONS.p1080, pixels: 1_300_000 },
  { resolution: RESOLUTIONS.p720, pixels: 600_000 },
] as const satisfies readonly { resolution: Resolution; pixels: number }[]

// The resolution every file of a title shares, from how many pixels each one's frame holds; null when they differ or one is not known.
export const sharedResolutionOf = (frames: readonly (number | null)[]): Resolution | null => {
  const each = new Set(
    frames.map((pixels) =>
      pixels === null
        ? null
        : (LEAST_PIXELS.find((least) => pixels >= least.pixels)?.resolution ?? null),
    ),
  )
  const [only] = each
  return each.size === 1 ? (only ?? null) : null
}
