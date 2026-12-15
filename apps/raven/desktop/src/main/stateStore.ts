import { parseJson } from '@/main/parseJson'
import { decode } from '@raven/core'
import { isMissingFile, type Timers } from '@shared/desktop'
import { EMPTY_STATE, isPlayerState, type PlayerState, upgradeState } from '@/main/playerState'

type WriteFileProps = { path: string; data: string }

type RenameProps = { from: string; to: string }

export type StateFs = {
  readFile: (path: string) => Promise<string>
  writeFile: (input: WriteFileProps) => Promise<void>
  rename: (input: RenameProps) => Promise<void>
}

export type JsonStore<T> = {
  read: () => T
  update: (change: (value: T) => T) => void
  flush: () => Promise<void>
  isDirty: () => boolean
  // Hears every update that changed the value, with the new one; the returned function stops it.
  subscribe: (listener: (value: T) => void) => () => void
}

export type StateStore = JsonStore<PlayerState>

export type JsonStoreOptions<T> = {
  fs: StateFs
  file: string
  initial: T
  timers: Timers
  debounceMs: number
  onError: (error: unknown) => void
  // `initial` is not what the file holds (an upgrade read it), so the next flush writes it.
  isInitialUnsaved?: boolean
}

// What a JSON file held: nothing, a value its guard accepts, or something else, now set aside.
export const JSON_READ_KINDS = { missing: 'missing', read: 'read', setAside: 'setAside' } as const

export type JsonRead<T> =
  | { kind: typeof JSON_READ_KINDS.missing }
  | { kind: typeof JSON_READ_KINDS.read; value: T }
  | { kind: typeof JSON_READ_KINDS.setAside }

type JsonFile<T> = {
  fs: StateFs
  file: string
  now: () => number
  guard: (value: unknown) => value is T
}

export const readJsonFile = async <T>({
  fs,
  file,
  now,
  guard,
}: JsonFile<T>): Promise<JsonRead<T>> => {
  const text = await fs.readFile(file).then(
    (read) => ({ found: true as const, read }),
    (error: unknown) => ({ found: false as const, error }),
  )
  if (!text.found && isMissingFile(text.error)) return { kind: JSON_READ_KINDS.missing }
  if (text.found) {
    const parsed = decode({ guard, value: parseJson(text.read) })
    if (guard(parsed)) return { kind: JSON_READ_KINDS.read, value: parsed }
  }
  // Keep the unreadable file for a person to inspect; the next save would otherwise replace it.
  await fs.rename({ from: file, to: `${file}.corrupt-${now()}` }).catch(() => undefined)
  return { kind: JSON_READ_KINDS.setAside }
}

export const loadJson = async <T>({ empty, ...input }: JsonFile<T> & { empty: T }): Promise<T> => {
  const read = await readJsonFile(input)
  return read.kind === JSON_READ_KINDS.read ? read.value : empty
}

type LoadStateProps = {
  fs: StateFs
  file: string
  now: () => number
}

export const loadState = async ({ fs, file, now }: LoadStateProps): Promise<PlayerState> =>
  upgradeState(await loadJson({ fs, file, now, guard: isPlayerState, empty: EMPTY_STATE }))

export const createJsonStore = <T>({
  fs,
  file,
  initial,
  timers,
  debounceMs,
  onError,
  isInitialUnsaved = false,
}: JsonStoreOptions<T>): JsonStore<T> => {
  const tmp = `${file}.tmp`
  let value = initial
  let version = isInitialUnsaved ? 1 : 0
  let savedVersion = 0
  let timer: unknown
  let queue = Promise.resolve()
  const listeners = new Set<(value: T) => void>()

  const report = (error: unknown): void => {
    try {
      onError(error)
    } catch {
      // A throwing reporter must not reject the queue, or every later write would be skipped.
    }
  }

  // Never rejects, so the queue it extends never rejects either.
  const writeIfDirty = async (): Promise<void> => {
    if (savedVersion === version) return
    const writing = { value, version }
    try {
      await fs.writeFile({ path: tmp, data: JSON.stringify(writing.value) })
      await fs.rename({ from: tmp, to: file })
      savedVersion = writing.version
    } catch (error) {
      report(error)
    }
  }

  const enqueue = (): Promise<void> => {
    queue = queue.then(writeIfDirty)
    return queue
  }

  const cancelTimer = () => {
    if (timer === undefined) return
    timers.clear(timer)
    timer = undefined
  }

  return {
    read: () => value,
    isDirty: () => savedVersion !== version,
    update: (change) => {
      const next = change(value)
      // A change that kept the same value has nothing to write.
      if (next === value) return
      value = next
      version += 1
      cancelTimer()
      timer = timers.set({
        run: () => {
          timer = undefined
          void enqueue()
        },
        ms: debounceMs,
      })
      Array.from(listeners).forEach((listener) => listener(next))
    },
    flush: () => {
      cancelTimer()
      return enqueue()
    },
    subscribe: (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}

export const createStateStore = (options: JsonStoreOptions<PlayerState>): StateStore =>
  createJsonStore(options)
