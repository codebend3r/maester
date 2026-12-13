import { describe, expect, it, mock } from 'bun:test'

import type { HandOffDevice } from '@/downloads/deviceDisk'

// The files the fake disk holds, by path, each with its size as iOS reports one: a BigInt.
const files = new Map<string, bigint>()

const DOCUMENTS = 'documents'

const pathIn = (parts: readonly unknown[]): string =>
  parts
    .map((part) => (part instanceof FakeFile ? part.path : String(part)))
    .filter((part) => part !== DOCUMENTS)
    .join('/')

class FakeDirectory {
  readonly path: string
  constructor(...parts: unknown[]) {
    this.path = pathIn(parts)
  }
  get exists(): boolean {
    return [...files.keys()].some((file) => file.startsWith(`${this.path}/`))
  }
  create(): void {}
  delete(): void {
    ;[...files.keys()]
      .filter((file) => file.startsWith(`${this.path}/`))
      .forEach((file) => files.delete(file))
  }
  list(): FakeDirectory[] {
    return []
  }
}

class FakeFile {
  readonly path: string
  constructor(...parts: unknown[]) {
    this.path = pathIn(parts)
  }
  get exists(): boolean {
    return files.has(this.path)
  }
  get size(): bigint {
    return files.get(this.path) ?? BigInt(0)
  }
  get uri(): string {
    return `file:///${this.path}`
  }
  get parentDirectory(): FakeDirectory {
    return new FakeDirectory(this.path.split('/').slice(0, -1).join('/'))
  }
  delete(): void {
    files.delete(this.path)
  }
  moveSync(to: FakeFile): void {
    files.set(to.path, this.size)
    files.delete(this.path)
  }
  static createDownloadTask(uri: string, part: FakeFile, options: FakeOptions) {
    return new FakeTask({ uri, part, options, resumeData: null })
  }
}

type FakeOptions = { sessionType: string; signal?: AbortSignal }

type FakeTaskProps = {
  uri: string
  part: FakeFile
  options: FakeOptions
  resumeData: string | null
}

// What one fake task did, in order: each started, resumed or paused, with its session.
const legs: { how: string; session: string; resumeData: string | null }[] = []

// The tasks made, the last one running.
const tasks: FakeTask[] = []

// The bytes a fake download writes once it finishes.
const WHOLE = BigInt(4_200_000)

/**
 * A download task as `expo-file-system`'s behaves: active once started, paused by `pause` (its
 * outcome resolving null), and settled by the test through `finish` or `fail`.
 */
// What a paused task saves: the shape `fromSavable` reads back.
type FakeSavable = { url: string; fileUri: string; resumeData: string }

type LaterProps = Parameters<HandOffDevice['later']>[0]

class FakeTask {
  state = 'idle'
  readonly props: FakeTaskProps
  private settleWith: (file: FakeFile | null) => void = () => undefined
  private failWith: (error: Error) => void = () => undefined
  // Whether pausing hands back resume data: false for a server that sends no validators.
  canResume = true
  constructor(props: FakeTaskProps) {
    this.props = props
    tasks.push(this)
  }
  get session(): string {
    return this.props.options.sessionType
  }
  private run(how: string): Promise<FakeFile | null> {
    this.state = 'active'
    legs.push({ how, session: this.session, resumeData: this.props.resumeData })
    return new Promise((resolve, reject) => {
      this.settleWith = resolve
      this.failWith = reject
    })
  }
  downloadAsync(): Promise<FakeFile | null> {
    return this.run('start')
  }
  resumeAsync(): Promise<FakeFile | null> {
    return this.run('resume')
  }
  pause(): void {
    legs.push({ how: 'pause', session: this.session, resumeData: null })
    this.state = 'paused'
    this.settleWith(null)
  }
  savable() {
    return {
      url: this.props.uri,
      fileUri: this.props.part.path,
      isDirectory: false,
      resumeData: this.canResume ? `resume-${tasks.indexOf(this)}` : undefined,
    }
  }
  finish(): void {
    files.set(this.props.part.path, WHOLE)
    this.state = 'completed'
    this.settleWith(this.props.part)
  }
  fail(): void {
    this.state = 'error'
    this.failWith(new Error('The network connection was lost.'))
  }
  acknowledged = 0
  async acknowledgeBackgroundCompletionAsync(): Promise<void> {
    this.acknowledged += 1
  }
  static fromSavable(saved: FakeSavable, options: FakeOptions) {
    const task = new FakeTask({
      uri: saved.url,
      part: new FakeFile(saved.fileUri),
      options,
      resumeData: saved.resumeData,
    })
    task.state = 'paused'
    return task
  }
}

// expo-file-system's module reaches the native side, which bun cannot load.
mock.module('expo-file-system', () => ({
  File: FakeFile,
  DownloadTask: FakeTask,
  Directory: FakeDirectory,
  Paths: { document: DOCUMENTS, availableDiskSpace: BigInt(64_000_000_000) },
}))

const { DOWNLOAD_SESSIONS, deviceDiskFor, handOffTransferFor } =
  await import('@/downloads/deviceDisk')

// An app the test puts away and brings back, and the timers it was asked to run later.
const appFake = () => {
  const watchers = new Set<(isForeground: boolean) => void>()
  const state = { isForeground: true }
  const timers: (() => void)[] = []
  return {
    device: {
      app: {
        isForeground: () => state.isForeground,
        watch: (onChange: (isForeground: boolean) => void) => {
          watchers.add(onChange)
          return () => watchers.delete(onChange)
        },
      },
      hasBackgroundSession: true,
      later: ({ run }: LaterProps) => {
        timers.push(run)
      },
    },
    set: (isForeground: boolean) => {
      state.isForeground = isForeground
      watchers.forEach((onChange) => onChange(isForeground))
    },
    watching: () => watchers.size,
    timers,
  }
}

const SOURCE = { uri: 'https://raven.test/media/7/file', headers: { cookie: 'a=1' } }

const PATH = 'downloads/s1/7/media.flac'

// Lets the transfer's awaits run.
const settled = () => new Promise((resolve) => setTimeout(resolve, 0))

const lastTask = (): FakeTask => {
  const task = tasks.at(-1)
  if (task === undefined) throw new Error('No task was started.')
  return task
}

const reset = () => {
  files.clear()
  legs.length = 0
  tasks.length = 0
}

describe('deviceDiskFor', () => {
  it('hands back a BigInt size as a number, so the bytes add up and persist', async () => {
    reset()
    const disk = deviceDiskFor({ transfer: handOffTransferFor(appFake().device) })
    const fetching = disk.fetch({
      source: SOURCE,
      path: 'downloads/s1/7/media.m4a',
      signal: null,
      onProgress: null,
    })
    await settled()
    lastTask().finish()
    const bytes = await fetching
    expect(bytes).toBe(4_200_000)
    expect(typeof bytes).toBe('number')
    expect(bytes + 1).toBe(4_200_001)
    expect(files.has('downloads/s1/7/media.m4a')).toBe(true)
    expect(files.has('downloads/s1/7/media.m4a.part')).toBe(false)
    expect(disk.freeBytes()).toBe(64_000_000_000)
  })
})

describe('handOffTransferFor', () => {
  it('keeps downloading in the background session once the app is put away or the screen locks', async () => {
    reset()
    const app = appFake()
    const disk = deviceDiskFor({ transfer: handOffTransferFor(app.device) })
    const fetching = disk.fetch({ source: SOURCE, path: PATH, signal: null, onProgress: null })
    await settled()
    app.set(false)
    await settled()
    lastTask().finish()
    expect(await fetching).toBe(4_200_000)
    expect(legs).toEqual([
      { how: 'start', session: DOWNLOAD_SESSIONS.foreground, resumeData: null },
      { how: 'pause', session: DOWNLOAD_SESSIONS.foreground, resumeData: null },
      { how: 'resume', session: DOWNLOAD_SESSIONS.background, resumeData: 'resume-0' },
    ])
    expect(files.has(PATH)).toBe(true)
  })

  it('carries on in the app again from where it got to once the app comes back', async () => {
    reset()
    const app = appFake()
    const disk = deviceDiskFor({ transfer: handOffTransferFor(app.device) })
    const fetching = disk.fetch({ source: SOURCE, path: PATH, signal: null, onProgress: null })
    await settled()
    app.set(false)
    await settled()
    app.set(true)
    await settled()
    lastTask().finish()
    await fetching
    expect(legs.map(({ how, session }) => `${how}:${session}`)).toEqual([
      'start:foreground',
      'pause:foreground',
      'resume:background',
      'pause:background',
      'resume:foreground',
    ])
    expect(legs.at(-1)?.resumeData).toBe('resume-1')
    expect(app.watching()).toBe(0)
  })

  it('starts in the background session when asked while the app is away', async () => {
    reset()
    const app = appFake()
    app.set(false)
    const disk = deviceDiskFor({ transfer: handOffTransferFor(app.device) })
    const fetching = disk.fetch({ source: SOURCE, path: PATH, signal: null, onProgress: null })
    await settled()
    const task = lastTask()
    task.finish()
    await fetching
    expect(legs).toEqual([
      { how: 'start', session: DOWNLOAD_SESSIONS.background, resumeData: null },
    ])
    expect(task.acknowledged).toBe(0)
    app.timers.forEach((run) => run())
    await settled()
    expect(task.acknowledged).toBe(1)
  })

  it('starts over in the new session when the server gave nothing to resume from', async () => {
    reset()
    const app = appFake()
    const disk = deviceDiskFor({ transfer: handOffTransferFor(app.device) })
    const fetching = disk.fetch({ source: SOURCE, path: PATH, signal: null, onProgress: null })
    await settled()
    lastTask().canResume = false
    app.set(false)
    await settled()
    lastTask().finish()
    await fetching
    expect(legs.map(({ how, session }) => `${how}:${session}`)).toEqual([
      'start:foreground',
      'pause:foreground',
      'start:background',
    ])
  })

  it('starts over when the system cuts the connection, and gives up after a few', async () => {
    reset()
    const app = appFake()
    const disk = deviceDiskFor({ transfer: handOffTransferFor(app.device) })
    const fetching = disk.fetch({ source: SOURCE, path: PATH, signal: null, onProgress: null })
    const failed = fetching.then(
      () => null,
      (error: unknown) => error,
    )
    await settled()
    lastTask().fail()
    await settled()
    lastTask().fail()
    await settled()
    lastTask().fail()
    expect(await failed).toBeInstanceOf(Error)
    expect(legs.filter(({ how }) => how === 'start')).toHaveLength(3)
    expect(files.has(`${PATH}.part`)).toBe(false)
  })

  it('never hands a download off where the system has no background session', async () => {
    reset()
    const app = appFake()
    const disk = deviceDiskFor({
      transfer: handOffTransferFor({ ...app.device, hasBackgroundSession: false }),
    })
    const fetching = disk.fetch({ source: SOURCE, path: PATH, signal: null, onProgress: null })
    await settled()
    app.set(false)
    await settled()
    lastTask().finish()
    await fetching
    expect(legs).toEqual([
      { how: 'start', session: DOWNLOAD_SESSIONS.foreground, resumeData: null },
    ])
  })
})
