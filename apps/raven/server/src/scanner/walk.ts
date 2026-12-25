import type { Dirent } from 'node:fs'
import { lstat, readdir, stat } from 'node:fs/promises'
import { basename, dirname, join, relative, sep } from 'node:path'
import { extensionOf } from '@raven/core'
import { ERROR_CODES, errorCode } from '@/errorMessage'
import { type Gate, createGate, mapWithConcurrency } from '@/work/concurrency'

/**
 * Folders that are never media: NAS housekeeping (Synology's @eaDir holds
 * its own thumbnails, #recycle its recycle bin), OS litter, and anything
 * hidden (checked separately, by the leading dot).
 */
export const SKIPPED_FOLDERS = {
  eaDir: '@eaDir',
  recycle: '#recycle',
  snapshot: '#snapshot',
  recycleBin: '$RECYCLE.BIN',
  systemVolumeInformation: 'System Volume Information',
  lostAndFound: 'lost+found',
} as const

const SKIPPED_NAMES: ReadonlySet<string> = new Set(Object.values(SKIPPED_FOLDERS))

// What a walk finds at a path it can use.
const ENTRY_KINDS = { dir: 'dir', file: 'file' } as const

type EntryKind = (typeof ENTRY_KINDS)[keyof typeof ENTRY_KINDS]

/**
 * Every scan's readdir and stat calls, across every library, pass through
 * this one gate. Node runs file calls on a small pool of worker threads (16,
 * see `threadpool.ts`), and the player's file reads use the same pool; over
 * SMB a stat takes about 90ms, so a scan left unchecked fills the pool and
 * video stalls behind it. Four for scans leaves the rest for playback
 * whatever is being scanned.
 */
export const SCAN_FILESYSTEM: Gate = createGate({ limit: 4 })

const isSkippedName = (name: string): boolean => name.startsWith('.') || SKIPPED_NAMES.has(name)

// Release samples ("movie-sample.mkv", "Sample/sample.mkv") would clutter every movie.
const isSample = (fileName: string): boolean => {
  const stem = fileName.slice(0, fileName.length - extensionOf(fileName).length - 1)
  return /(^|[-._ ])sample$/i.test(stem)
}

type IsIndexedProps = {
  fileName: string
  // The extensions the library indexes: its videos, or its audio files.
  extensions: readonly string[]
}

const isIndexed = ({ fileName, extensions }: IsIndexedProps): boolean =>
  extensions.includes(extensionOf(fileName)) && !isSample(fileName)

// A video file a walk found, with what the scanner diffs against the index.
export type FoundFile = {
  path: string
  // The library path the walk found it under.
  root: string
  size: number
  mtimeMs: number
}

type IsUnderProps = { path: string; root: string }

// Whether `path` is `root` or lies under it.
export const isUnder = ({ path, root }: IsUnderProps): boolean =>
  path === root || path.startsWith(root.endsWith('/') ? root : `${root}/`)

type IsWithinProps = { path: string; places: ReadonlySet<string> }

/**
 * Whether `path` is one of `places` or lies under one, by its own folders rather than by each
 * place in turn: a share that drops can leave thousands of them, against a library of thousands.
 */
export const isWithin = ({ path, places }: IsWithinProps): boolean => {
  if (places.has(path)) return true
  const parent = dirname(path)
  return parent !== path && isWithin({ path: parent, places })
}

// The places not already under another: a folder copied in arrives with each of its files.
export const outermost = (places: readonly string[]): string[] => {
  const distinct = [...new Set(places)]
  return distinct.filter(
    (place) => !distinct.some((other) => other !== place && isUnder({ path: place, root: other })),
  )
}

type IsSkippedPlaceProps = { root: string; path: string }

// Whether a walk from `root` would skip `path`: it sits in, or is, a hidden or NAS folder.
export const isSkippedPlace = ({ root, path }: IsSkippedPlaceProps): boolean =>
  relative(root, path).split(sep).some(isSkippedName)

export type WalkResult = {
  files: FoundFile[]
  /**
   * Places that could not be read (an unmounted share, a typo, a share that
   * dropped partway through the walk): a library path, or a folder or a file
   * under one. Nothing says they have gone, so what the index holds under
   * them stays.
   */
  unreadable: string[]
}

type Listing = {
  dirs: string[]
  files: string[]
  // The folder itself, or the links in it whose target would not say what it is.
  unreadable: string[]
}

const GONE_CODES: ReadonlySet<string | null> = new Set([ERROR_CODES.enoent, ERROR_CODES.enotdir])

// Whether a failed look says nothing is there, rather than that the disk did not answer.
const saysGone = (error: unknown): boolean => GONE_CODES.has(errorCode(error))

type IfThereProps<T> = { look: Promise<T> }

// What a look at a path found, or null when nothing is there; any other failure is thrown.
const ifThere = async <T>({ look }: IfThereProps<T>): Promise<T | null> => {
  try {
    return await look
  } catch (error) {
    if (saysGone(error)) return null
    throw error
  }
}

type ClassifyProps = {
  dir: string
  entry: Dirent
  gate: Gate
}

// What a walk finds in a folder: an entry it can use, one it passes over, or one it could not read.
const ENTRY_LOOKS = { ...ENTRY_KINDS, skipped: 'skipped', unread: 'unread' } as const

type EntryLook = (typeof ENTRY_LOOKS)[keyof typeof ENTRY_LOOKS]

// A symlink is followed to a file, never to a folder, so a loop cannot trap the walk.
const classify = async ({ dir, entry, gate }: ClassifyProps): Promise<EntryLook> => {
  if (entry.isDirectory()) return ENTRY_LOOKS.dir
  if (entry.isFile()) return ENTRY_LOOKS.file
  if (!entry.isSymbolicLink()) return ENTRY_LOOKS.skipped
  try {
    const target = await ifThere({ look: gate.run(() => stat(join(dir, entry.name))) })
    return target?.isFile() ? ENTRY_LOOKS.file : ENTRY_LOOKS.skipped
  } catch {
    return ENTRY_LOOKS.unread
  }
}

type ListProps = { dir: string; gate: Gate; extensions: readonly string[] }

/**
 * One folder's entries. A folder that fails, as one missing since its parent named it does, is
 * unreadable rather than empty: a share going away looks the same, and the next walk settles it.
 */
const list = async ({ dir, gate, extensions }: ListProps): Promise<Listing> => {
  try {
    const entries = await gate.run(() => readdir(dir, { withFileTypes: true }))
    const looks = await Promise.all(
      entries
        .filter((entry) => !isSkippedName(entry.name))
        .map(async (entry) => ({
          name: entry.name,
          look: await classify({ dir, entry, gate }),
        })),
    )
    const pathsOf = (wanted: EntryLook): string[] =>
      looks.filter(({ look }) => look === wanted).map(({ name }) => join(dir, name))
    return {
      dirs: pathsOf(ENTRY_LOOKS.dir),
      files: pathsOf(ENTRY_LOOKS.file).filter((path) =>
        isIndexed({ fileName: basename(path), extensions }),
      ),
      unreadable: pathsOf(ENTRY_LOOKS.unread),
    }
  } catch {
    return { dirs: [], files: [], unreadable: [dir] }
  }
}

type Tree = { files: string[]; folders: string[]; unreadable: string[] }

// What the walk has so far, and the folders its next level reads.
type LevelProps = Tree & { dirs: string[] }

type WalkTreeProps = {
  root: string
  limit: number
  gate: Gate
  extensions: readonly string[]
  // Told how many videos each folder held, as each is read.
  onFound?: (count: number) => void
}

// Breadth-first, one level at a time, so no more than `limit` folders are open at once.
const walkTree = async ({
  root,
  limit,
  gate,
  extensions,
  onFound,
}: WalkTreeProps): Promise<Tree> => {
  const level = async ({ dirs, files, folders, unreadable }: LevelProps): Promise<Tree> => {
    if (dirs.length === 0) return { files, folders, unreadable }
    const listings = await mapWithConcurrency({
      items: dirs,
      limit,
      fn: async (dir) => {
        const listing = await list({ dir, gate, extensions })
        if (listing.files.length > 0) onFound?.(listing.files.length)
        return listing
      },
    })
    return level({
      dirs: listings.flatMap((listing) => listing.dirs),
      files: [...files, ...listings.flatMap((listing) => listing.files)],
      folders: [...folders, ...dirs],
      unreadable: [...unreadable, ...listings.flatMap((listing) => listing.unreadable)],
    })
  }

  return level({ dirs: [root], files: [], folders: [], unreadable: [] })
}

type FoldersUnderProps = {
  root: string
  limit?: number
  gate?: Gate
}

// Every folder at and under `root` that a walk enters, for watching them one by one.
export const foldersUnder = async ({
  root,
  limit = 16,
  gate = SCAN_FILESYSTEM,
}: FoldersUnderProps): Promise<string[]> =>
  (await walkTree({ root, limit, gate, extensions: [] })).folders

type KindOfProps = {
  place: string
  root: string
  gate: Gate
}

/**
 * What is at a place: a folder, a file, or nothing. A library path is
 * followed wherever it leads; below one, a symlink counts only when it leads
 * to a file, as in the walk. It throws when the disk does not say.
 */
const kindOf = async ({ place, root, gate }: KindOfProps): Promise<EntryKind | null> => {
  const info = await ifThere({
    look: gate.run(() => (place === root ? stat(place) : lstat(place))),
  })
  if (info?.isDirectory()) return ENTRY_KINDS.dir
  if (info?.isFile()) return ENTRY_KINDS.file
  if (!info?.isSymbolicLink()) return null
  const target = await ifThere({ look: gate.run(() => stat(place)) })
  return target?.isFile() ? ENTRY_KINDS.file : null
}

type Look = Pick<Tree, 'files' | 'unreadable'>

type LookAtProps = {
  place: string
  root: string
  limit: number
  gate: Gate
  extensions: readonly string[]
  onFound?: (count: number) => void
}

/**
 * The media files at one place under a library path. A folder is walked and a
 * file taken as it is. A place that is not there holds nothing, so what the
 * index had there has gone, unless its library path is missing too, which
 * says the share is down rather than the files deleted.
 */
const lookAt = async ({
  place,
  root,
  limit,
  gate,
  extensions,
  onFound,
}: LookAtProps): Promise<Look> => {
  try {
    const kind = await kindOf({ place, root, gate })
    if (kind === ENTRY_KINDS.dir) {
      return await walkTree({ root: place, limit, gate, extensions, onFound })
    }
    if (kind === ENTRY_KINDS.file) {
      const files = isIndexed({ fileName: basename(place), extensions }) ? [place] : []
      return { files, unreadable: [] }
    }
    const isRootThere =
      place !== root && (await kindOf({ place: root, root, gate })) === ENTRY_KINDS.dir
    return { files: [], unreadable: isRootThere ? [] : [root] }
  } catch {
    return { files: [], unreadable: [place] }
  }
}

// The size and modification time a walk may take for a file instead of reading them.
export type KnownStats = Pick<FoundFile, 'size' | 'mtimeMs'>

const statsOf = ({ size, mtimeMs }: KnownStats): KnownStats => ({
  size,
  mtimeMs: Math.round(mtimeMs),
})

type WalkVideosProps = {
  roots: readonly string[]
  // The extensions the library indexes, by its type: `extensionsFor`.
  extensions: readonly string[]
  places?: readonly string[]
  limit?: number
  gate?: Gate
  // Once aborted, every filesystem call the walk has left fails at once, so it ends quickly.
  signal?: AbortSignal
  // Told how many videos each folder held as the walk reads it, for a count that climbs.
  onFound?: (count: number) => void
  // What is already known of a file at this path, or null to read it from disk.
  known?: (path: string) => KnownStats | null
}

/**
 * Every media file of the library's type at the given places under its paths, with the
 * size and mtime the scanner diffs against the index; a full scan's places
 * are the paths themselves. Places outside the paths, or in a folder the
 * walk skips, are passed over. A file reachable from two overlapping paths
 * is reported once, under the first. `limit` caps the folders and files
 * this walk has open; `gate` caps filesystem calls across every walk that
 * shares it. A file `known` answers for is taken as it says, without a
 * stat: a quick scan reads only the folders and the files new to it.
 */
export const walkVideos = async ({
  roots,
  extensions,
  places = roots,
  limit = 16,
  gate: sharedGate = SCAN_FILESYSTEM,
  signal,
  onFound,
  known = () => null,
}: WalkVideosProps): Promise<WalkResult> => {
  const gate: Gate = signal
    ? {
        run: (task) =>
          sharedGate.run(async () => {
            signal.throwIfAborted()
            return task()
          }),
      }
    : sharedGate
  const looked = await Promise.all(
    places
      .flatMap((place) => {
        const root = roots.find((candidate) => isUnder({ path: place, root: candidate }))
        return root == null || isSkippedPlace({ root, path: place }) ? [] : [{ place, root }]
      })
      .map(async ({ place, root }) => ({
        root,
        ...(await lookAt({ place, root, limit, gate, extensions, onFound })),
      })),
  )
  const seen = new Set<string>()
  const candidates = looked.flatMap(({ root, files }) =>
    files
      .filter((path) => {
        if (seen.has(path)) return false
        seen.add(path)
        return true
      })
      .map((path) => ({ root, path })),
  )
  const stated = await mapWithConcurrency({
    items: candidates,
    limit,
    fn: async ({ root, path }): Promise<WalkResult> => {
      const had = known(path)
      if (had) return { files: [{ path, root, ...statsOf(had) }], unreadable: [] }
      try {
        const info = await gate.run(() => stat(path))
        return { files: [{ path, root, ...statsOf(info) }], unreadable: [] }
      } catch {
        return { files: [], unreadable: [path] }
      }
    },
  })
  return {
    files: stated.flatMap(({ files }) => files),
    unreadable: [...new Set([...looked, ...stated].flatMap(({ unreadable }) => unreadable))],
  }
}
