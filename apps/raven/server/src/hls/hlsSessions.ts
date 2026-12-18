import { randomBytes } from 'node:crypto'
import { mkdirSync, rmSync } from 'node:fs'
import { mkdir, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import {
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common'
import {
  HLS_IDLE_MS,
  HLS_KEPT_SEGMENTS,
  MEDIA_TICKET_SECONDS,
  type StreamQuality,
} from '@raven/core'
import { type AccountPass, type PassAccess, type PassGrant, openPass } from '@/auth/accountPasses'
import { AUTH_ENCODINGS } from '@/auth/accessToken'
import { CLOCK, type Clock } from '@/clock'
import { type WarmAsked, WarmHolds } from '@/playback/warmHolds'
import { SERVER_CONFIG, type ServerConfig } from '@/config'
import { FfmpegService } from '@/ffmpeg/ffmpegService'
import type { HlsDialect } from '@/ffmpeg/ffmpegVersion'
import { type HlsSource, hlsArgs } from '@/ffmpeg/hlsArgs'
import { mintCapability } from '@/hls/hlsCapability'
import { PLAN_OPENING, type PlanStart } from '@/hls/segmentPlan'
import { markedBySlot } from '@/deploy/deploySlot'
import { splitSegmentFile } from '@/hls/segmentFiles'
import { RunReplaced, SegmentRun } from '@/hls/segmentRun'
import { messageOf } from '@shared/server'

// How many times a request cuts its segment again when the listed file cannot be read.
const MAX_READ_MISSES = 2

/**
 * How long an init with no run waits for a segment request to start one
 * before it starts its own at 0. Short, since a player may ask for the
 * init alone first and wait for it before asking for any segment, as
 * ExoPlayer's `HlsMediaChunk` does.
 */
export const HLS_INIT_GRACE_MS = 1500

// How many sessions the server keeps; minting one more drops the longest idle.
export const HLS_SESSION_CAP = 8

/**
 * A session unasked for this long is forgotten: no legacy ticket that
 * opened it is still good, and a player gone this long opens it again.
 */
const HLS_RECORD_MS = MEDIA_TICKET_SECONDS * 1000

type SegmentsPastKeepingProps = {
  segments: Iterable<number>
  furthest: number
}

/**
 * The segments a session lets go of once `furthest` is asked for: all but
 * the last `HLS_KEPT_SEGMENTS` at or behind it.
 */
export const segmentsPastKeeping = ({ segments, furthest }: SegmentsPastKeepingProps): number[] =>
  [...segments].filter((n) => n <= furthest - HLS_KEPT_SEGMENTS)

// What a request for a session that is not kept, or not for it, is told.
export const noSuchSession = (): NotFoundException =>
  new NotFoundException('No such stream session; open the stream again')

// What a request for a session that ended while it waited is told.
const sessionEnded = (): NotFoundException =>
  new NotFoundException('This stream session has ended; open the stream again')

// No run started while an init waited for one, so it starts one itself.
class LaunchTimeout extends Error {
  constructor() {
    super('No run started')
    this.name = 'LaunchTimeout'
  }
}

/**
 * A minted session: the media it plays, the size the viewer asked a
 * transcode for (null for the settings'), the source every one of its
 * runs reads, and the capability its routes take in place of a ticket,
 * the secret of its account pass, when an account opened it (null
 * otherwise).
 */
export type HlsSession = HlsSource & {
  id: string
  mediaId: number
  asked: StreamQuality | null
  capability: string | null
  // Where the player opens it, which its video playlist names and its first run converts from.
  start: PlanStart
}

type Entry = {
  session: HlsSession
  // The account pass its capability is the secret of, which ends the session as it ends; null for a session with none.
  pass: AccountPass | null
  keyframesFor: (() => readonly number[] | null) | null
  // Whether it has said that a restart without keyframes may start late.
  hasWarnedOfSeek: boolean
  folder: string
  lastAskedAt: number
  cancelTimers: () => void
  run: SegmentRun | null
  runs: number
  // The whole file of each segment on disk. A file not listed here is never served.
  written: Map<number, string>
  init: Uint8Array | null
  // A run's first file, which the init is cut from when it is first asked for.
  initSource: string | null
  // Inits waiting for the next run to start.
  launches: Set<() => void>
  // Decisions take turns, so two never start runs over each other.
  turn: Promise<unknown>
}

const STEPS = { ready: 'ready', wait: 'wait' } as const

// What a request does next: read the file, or wait and decide again.
type Step<T> =
  | { kind: typeof STEPS.ready; value: T }
  | { kind: typeof STEPS.wait; until: Promise<void> }

const ready = <T>(value: T): Step<T> => ({ kind: STEPS.ready, value })

const SIGNAL_EVENTS = { abort: 'abort' } as const

type UntilOrGoneProps = {
  until: Promise<void>
  signal: AbortSignal | undefined
}

/**
 * Waits for `until`, or rejects with the signal's reason once the request's
 * client has gone, so a request nobody reads any more starts no run when
 * its wait ends. What `until` settles with later is let go.
 */
const untilOrGone = ({ until, signal }: UntilOrGoneProps): Promise<void> => {
  if (!signal) return until
  return new Promise<void>((resolve, reject) => {
    const gone = () => reject(signal.reason)
    if (signal.aborted) {
      gone()
      return
    }
    signal.addEventListener(SIGNAL_EVENTS.abort, gone, { once: true })
    until.finally(() => signal.removeEventListener(SIGNAL_EVENTS.abort, gone)).then(resolve, reject)
  })
}

// Waits, then decides again; a run replaced under the wait is only a reason to ask again.
const waitThenRetry = <T>(until: Promise<unknown>): Step<T> => ({
  kind: STEPS.wait,
  until: until.then(
    () => undefined,
    (error: unknown) => {
      if (!(error instanceof RunReplaced)) throw error
    },
  ),
})

type HlsSessionsMintProps = {
  mediaId: number
  asked: StreamQuality | null
  source: HlsSource
  /**
   * For a source whose seek lands mid-GOP (MPEG-TS), its keyframes as
   * far as they are known when a run starts; null for any other.
   */
  keyframesFor: (() => readonly number[] | null) | null
  // The account an account ticket opened it for; null for any other caller.
  access: PassAccess | null
  // Where the player opens it; its start when left out.
  start?: PlanStart
}

type HlsSessionsPrimeProps = { session: string }

type HlsSessionsHoldProps = Omit<WarmAsked, 'mediaId'> & { session: string }

type HlsSessionsGetProps = { mediaId: number; session: string; key?: unknown }

type HlsSessionsOpenedByProps = { mediaId: number; session: string; key: unknown }

type HlsSessionsGrantOfProps = { mediaId: number; session: string; capability: string }

type HlsSessionsInitProps = { session: string; signal?: AbortSignal }

type HlsSessionsSegmentProps = {
  session: string
  n: number
  signal?: AbortSignal
}

type HlsSessionsDropProps = { mediaId: number }

type HlsSessionsEnqueueProps<T> = { entry: Entry; work: () => Promise<T> }

type HlsSessionsInTurnProps<T> = { entry: Entry; work: () => Promise<T> }

type HlsSessionsServeProps = {
  entry: Entry
  n: number
  misses: number
  signal: AbortSignal | undefined
}

type HlsSessionsLocateProps = { entry: Entry; n: number }

type HlsSessionsCutInitProps = {
  entry: Entry
  canStart: boolean
  signal: AbortSignal | undefined
}

type HlsSessionsInitStepProps = {
  entry: Entry
  canStart: boolean
}

type HlsSessionsRestartProps = { entry: Entry; from: number }

type HlsSessionsStopRunProps = { entry: Entry; reason: Error }

type HlsSessionsLaunchProps = {
  entry: Entry
  from: number
  folder: string
  dialect: HlsDialect
}

type HlsSessionsSeekKeyframesOfProps = {
  entry: Entry
  from: number
}

type HlsSessionsRecordProps = {
  entry: Entry
  n: number
  path: string
  isFirst: boolean
}

type HlsSessionsPruneProps = { entry: Entry; n: number }

// A session a key opens, and the pass it grants, if any.
type OpenedSession = { entry: Entry; grant: PassGrant | null }

/**
 * The HLS streams being played: each a session whose segments one ffmpeg
 * run at a time writes into `<dataDir>/hls/<session>/`, started only when
 * a segment is asked for. A request is served from the folder when its
 * segment is whole there, waits when the run is about to write it, and
 * otherwise has the run killed and one started at that segment, which cuts
 * the same segments a run from the start would. A run killed for a later
 * request has first written the segment it was started for, or stalled on
 * it, so every request is served in the end. A run ten segments ahead of
 * the furthest asked for is paused until asked further, and only the last
 * `HLS_KEPT_SEGMENTS` behind the furthest asked stay on disk.
 *
 * A session nobody asks for in `HLS_IDLE_MS` rests: its run is killed and
 * its files deleted, but it is kept, so a player paused for longer resumes
 * with a new run. It is forgotten after `MEDIA_TICKET_SECONDS` unasked, or
 * when it is the longest idle and an eighth is minted.
 *
 * A session an account's ticket opened has an account pass, whose secret
 * is a capability of its own, which its routes take in place of the
 * ticket, so it outlives the ticket's five minutes, though never past
 * `ACCOUNT_PASS_MS` from the mint. The pass and the session end together:
 * forgotten, dropped, evicted, ended when the account loses access, or
 * asked for past that deadline. Sessions live in memory alone, so a
 * restart ends every one.
 */
@Injectable()
export class HlsSessions implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(HlsSessions.name)
  private readonly root: string
  private readonly slot: ServerConfig['deploySlot']
  private readonly entries = new Map<string, Entry>()
  // Sessions warm-ups opened, held for their players.
  private readonly held: WarmHolds<Entry>
  private readonly cleanups = new Set<Promise<void>>()

  constructor(
    @Inject(SERVER_CONFIG) config: ServerConfig,
    @Inject(FfmpegService) private readonly ffmpeg: FfmpegService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {
    this.slot = config.deploySlot
    this.held = new WarmHolds<Entry>({ clock, end: (entry) => this.end(entry) })
    // Each slot keeps its own folder, so a new instance never clears one the draining instance still serves.
    this.root = join(config.dataDir, 'hls', config.deploySlot ?? '')
  }

  // What is on disk belongs to sessions of the last run of the server in this slot, all gone.
  onModuleInit(): void {
    rmSync(this.root, { recursive: true, force: true })
    mkdirSync(this.root, { recursive: true })
  }

  async onModuleDestroy(): Promise<void> {
    ;[...this.entries.values()].forEach((entry) => this.end(entry))
    await Promise.all(this.cleanups)
  }

  // Opens a session. Nothing runs until `prime` or a request starts it.
  mint({
    mediaId,
    asked,
    source,
    keyframesFor,
    access,
    start = PLAN_OPENING,
  }: HlsSessionsMintProps): HlsSession {
    const kept = [...this.entries.values()]
    if (kept.length >= HLS_SESSION_CAP) {
      this.end(
        kept.reduce((idlest, entry) => (entry.lastAskedAt < idlest.lastAskedAt ? entry : idlest)),
      )
    }
    const capability = access === null ? null : mintCapability({ slot: this.slot })
    const session = {
      ...source,
      id: markedBySlot({
        secret: randomBytes(16).toString(AUTH_ENCODINGS.base64url),
        slot: this.slot,
      }),
      mediaId,
      asked,
      capability,
      start,
    }
    const entry: Entry = {
      session,
      pass: null,
      keyframesFor,
      hasWarnedOfSeek: false,
      folder: join(this.root, session.id),
      lastAskedAt: this.clock.now(),
      cancelTimers: () => undefined,
      run: null,
      runs: 0,
      written: new Map(),
      init: null,
      initSource: null,
      launches: new Set(),
      turn: Promise.resolve(),
    }
    this.entries.set(session.id, entry)
    this.touch(entry)
    if (access !== null && capability !== null) {
      // Kept before the pass opens, since a pass whose account is already gone ends it at once.
      entry.pass = openPass({
        secret: capability,
        mediaId,
        access,
        clock: this.clock,
        onEnd: () => this.end(entry),
      })
    }
    return session
  }

  /**
   * Starts the session's first run at the segment its player opens at, as
   * the master playlist is answered, so the init and that segment are being
   * cut while the player reads its playlists rather than after it asks.
   * A session with a run already, or one gone, is left as it is. Never
   * rejects: a run that fails to start is started again by the first request.
   */
  async prime({ session }: HlsSessionsPrimeProps): Promise<void> {
    const entry = this.entries.get(session)
    if (!entry) return
    await this.enqueue({
      entry,
      work: async () => {
        if (entry.run) return
        await this.restart({ entry, from: entry.session.start.segment })
      },
    }).catch((error: unknown) => {
      this.logger.warn(
        `Media ${entry.session.mediaId}'s first run did not start: ${messageOf(error)}`,
      )
    })
  }

  /**
   * Holds a session a warm-up opened for the player that claims it, for `HLS_PREPARED_MS`, after
   * which it ends unclaimed. It does not rest meanwhile, so what its first run cut is still there.
   * An account holds `HLS_PREPARED_CAPS.account` at most and the server `HLS_PREPARED_CAPS.server`:
   * one more ends the oldest.
   */
  hold({ session, key, owner, ask }: HlsSessionsHoldProps): void {
    const entry = this.entries.get(session)
    if (!entry) return
    this.held.hold({ key, owner, ask, mediaId: entry.session.mediaId, value: entry })
  }

  /**
   * The held session a warm-up opened under `key`, when the same account asks the same of the
   * same media, taken off hold and played from then on as any other; null otherwise.
   */
  claim(asked: WarmAsked): HlsSession | null {
    const entry = this.held.claim(asked)
    if (!entry) return null
    this.touch(entry)
    return entry.session
  }

  /**
   * The session, when it is kept, plays this media, and `key` is its
   * capability or it has none: once it has one, nothing else opens it, and
   * a request past the capability's deadline ends it.
   */
  get({ mediaId, session, key }: HlsSessionsGetProps): HlsSession | null {
    const opened = this.openedBy({ mediaId, session, key })
    if (!opened) return null
    this.touch(opened.entry)
    return opened.entry.session
  }

  // What `capability` lets a request to this session of this media through as, or null when it opens none.
  grantOf({ mediaId, session, capability }: HlsSessionsGrantOfProps): PassGrant | null {
    return this.openedBy({ mediaId, session, key: capability })?.grant ?? null
  }

  /**
   * The `ftyp moov` every segment of the session plays after, cut from a
   * run's first file and kept for the session's life, rests included. With
   * no run, it waits `HLS_INIT_GRACE_MS` for a segment request to start
   * one, and then starts one itself at the segment the player opens at. `signal` is the
   * request's: once it aborts, the init is no longer waited for.
   */
  async init({ session, signal }: HlsSessionsInitProps): Promise<Uint8Array> {
    return this.cutInit({ entry: this.entryOf(session), canStart: false, signal })
  }

  /**
   * Segment `n`'s `moof mdat` boxes, once it is whole. `signal` is the
   * request's: once it aborts, the request decides nothing more, so a
   * client that left starts and kills no run.
   */
  async segment({ session, n, signal }: HlsSessionsSegmentProps): Promise<Uint8Array> {
    const entry = this.entryOf(session)
    if (!Number.isInteger(n) || n < 0 || n >= entry.session.plan.boundaries.length) {
      throw new NotFoundException(`No segment ${n} in this stream`)
    }
    return this.serve({ entry, n, misses: 0, signal })
  }

  // Forgets every session playing a media, whose file is gone.
  drop({ mediaId }: HlsSessionsDropProps): void {
    ;[...this.entries.values()]
      .filter((entry) => entry.session.mediaId === mediaId)
      .forEach((entry) => this.end(entry))
  }

  private entryOf(session: string): Entry {
    const entry = this.entries.get(session)
    if (!entry) throw noSuchSession()
    return entry
  }

  // The kept session of this media that `key` opens, and what its pass grants (null for a session with none).
  private openedBy({ mediaId, session, key }: HlsSessionsOpenedByProps): OpenedSession | null {
    const entry = this.entries.get(session)
    if (!entry || entry.session.mediaId !== mediaId) return null
    if (entry.pass === null) return { entry, grant: null }
    const grant = entry.pass.grantFor({ given: key, mediaId })
    return grant === null ? null : { entry, grant }
  }

  private isKept(entry: Entry): boolean {
    return this.entries.get(entry.session.id) === entry
  }

  // Runs `work` once every decision queued before it is done.
  private enqueue<T>({ entry, work }: HlsSessionsEnqueueProps<T>): Promise<T> {
    const result = entry.turn.then(() => {
      if (!this.isKept(entry)) throw sessionEnded()
      return work()
    })
    entry.turn = result.catch(() => undefined)
    return result
  }

  // A request's decision: it counts as the session being asked for, before and after.
  private async inTurn<T>({ entry, work }: HlsSessionsInTurnProps<T>): Promise<T> {
    this.touch(entry)
    try {
      return await this.enqueue({ entry, work })
    } finally {
      if (this.isKept(entry)) this.touch(entry)
    }
  }

  private touch(entry: Entry): void {
    entry.lastAskedAt = this.clock.now()
    entry.cancelTimers()
    const cancelRest = this.clock.after({ ms: HLS_IDLE_MS, run: () => this.rest(entry) })
    const cancelEnd = this.clock.after({ ms: HLS_RECORD_MS, run: () => this.end(entry) })
    entry.cancelTimers = () => {
      cancelRest()
      cancelEnd()
    }
  }

  // `misses` counts the files listed for `n` that could not be read.
  private async serve({ entry, n, misses, signal }: HlsSessionsServeProps): Promise<Uint8Array> {
    const step = await this.inTurn({
      entry,
      work: async () => {
        if (signal) signal.throwIfAborted()
        return this.locate({ entry, n })
      },
    })
    if (step.kind === STEPS.wait) {
      await untilOrGone({ until: step.until, signal })
      return this.serve({ entry, n, misses, signal })
    }
    try {
      return splitSegmentFile(await readFile(step.value)).media
    } catch (error) {
      // Deleted since, as no longer kept or by a rest: cut it again, but not forever.
      if (misses >= MAX_READ_MISSES) throw error
      if (entry.written.get(n) === step.value) entry.written.delete(n)
      return this.serve({ entry, n, misses: misses + 1, signal })
    }
  }

  // Where segment `n` is, or what to wait for before asking again.
  private async locate({ entry, n }: HlsSessionsLocateProps): Promise<Step<string>> {
    const run = entry.run
    if (run) run.ask(n)
    const path = entry.written.get(n)
    if (path) {
      await this.prune({ entry, n })
      return ready(path)
    }
    if (run && run.isWrittenSoon(n)) return waitThenRetry(run.waitFor(n))
    /**
     * A run is not killed before it has written what it was started for, or
     * stalled on it, so two requests far apart cannot keep replacing each
     * other's runs.
     */
    if (run && !run.canBeReplaced) {
      return waitThenRetry(
        run.waitForStart().catch((error: unknown) => {
          if (error instanceof NotFoundException) throw error
        }),
      )
    }
    const fresh = await this.restart({ entry, from: n })
    return waitThenRetry(fresh.waitFor(n))
  }

  private async cutInit({ entry, canStart, signal }: HlsSessionsCutInitProps): Promise<Uint8Array> {
    const step = await this.inTurn({
      entry,
      work: async () => {
        if (signal) signal.throwIfAborted()
        return this.initStep({ entry, canStart })
      },
    })
    if (step.kind === STEPS.ready) return step.value
    const hasTimedOut = await this.timedOut(untilOrGone({ until: step.until, signal }))
    return this.cutInit({ entry, canStart: hasTimedOut, signal })
  }

  private async initStep({ entry, canStart }: HlsSessionsInitStepProps): Promise<Step<Uint8Array>> {
    if (entry.init) return ready(entry.init)
    if (entry.initSource) {
      // Read when asked, so a failed read is tried again on the next request.
      const bytes = await readFile(entry.initSource)
      entry.init = splitSegmentFile(bytes).init
      return ready(entry.init)
    }
    const run = entry.run
    if (run && !run.hasStarted) return waitThenRetry(run.waitFor(run.from))
    if (!canStart) return { kind: STEPS.wait, until: this.nextLaunch(entry) }
    const from = entry.session.start.segment
    const fresh = await this.restart({ entry, from })
    return waitThenRetry(fresh.waitFor(from))
  }

  // Whether waiting ended with no run started; the next launch resolves it false.
  private timedOut(until: Promise<void>): Promise<boolean> {
    return until.then(
      () => false,
      (error: unknown) => {
        if (error instanceof LaunchTimeout) return true
        throw error
      },
    )
  }

  private nextLaunch(entry: Entry): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      const launched = () => {
        cancel()
        resolve()
      }
      const cancel = this.clock.after({
        ms: HLS_INIT_GRACE_MS,
        run: () => {
          entry.launches.delete(launched)
          reject(new LaunchTimeout())
        },
      })
      entry.launches.add(launched)
    })
  }

  private async restart({ entry, from }: HlsSessionsRestartProps): Promise<SegmentRun> {
    await this.stopRun({ entry, reason: new RunReplaced() })
    const dialect = await this.ffmpeg.hlsDialect()
    entry.runs += 1
    /**
     * Each run writes into a folder of its own, so a segment another run
     * wrote stays whole and servable while this one writes its own.
     */
    const folder = join(entry.folder, String(entry.runs))
    await mkdir(folder, { recursive: true })
    if (!this.isKept(entry)) {
      await rm(entry.folder, { recursive: true, force: true })
      throw sessionEnded()
    }
    const run = this.launch({ entry, from, folder, dialect })
    this.release(entry)
    return run
  }

  // Takes the session's run off it and stops it, failing its waiters with `reason`.
  private async stopRun({ entry, reason }: HlsSessionsStopRunProps): Promise<void> {
    const run = entry.run
    entry.run = null
    if (run) await run.stop(reason)
  }

  // Lets every init waiting for a run go and decide again.
  private release(entry: Entry): void {
    entry.launches.forEach((launched) => launched())
    entry.launches.clear()
  }

  private launch({ entry, from, folder, dialect }: HlsSessionsLaunchProps): SegmentRun {
    const child = this.ffmpeg.segment(
      hlsArgs({
        source: entry.session,
        from,
        folder,
        seekKeyframes: this.seekKeyframesOf({ entry, from }),
        dialect,
      }),
    )
    const run = new SegmentRun({
      child,
      folder,
      from,
      last: entry.session.plan.boundaries.length - 1,
      clock: this.clock,
      onSegment: ({ n, path }) => this.record({ entry, n, path, isFirst: n === from }),
      onEnd: () => {
        if (entry.run === run) entry.run = null
      },
    })
    entry.run = run
    return run
  }

  // A transport stream's keyframes for a restart, saying once per session when they are not probed yet.
  private seekKeyframesOf({
    entry,
    from,
  }: HlsSessionsSeekKeyframesOfProps): readonly number[] | null {
    if (!entry.keyframesFor) return null
    const keyframes = entry.keyframesFor()
    if (keyframes == null && from > 0 && !entry.hasWarnedOfSeek) {
      entry.hasWarnedOfSeek = true
      this.logger.warn(
        `Media ${entry.session.mediaId}'s keyframes are not probed yet, so a restart at segment ${from} may start late`,
      )
    }
    return keyframes
  }

  // Lists a segment a run has written whole, and its run's first file as the init's source.
  private record({ entry, n, path, isFirst }: HlsSessionsRecordProps): void {
    if (entry.written.has(n)) {
      // Another run's copy is whole and may be being read; this one is spare.
      rm(path, { force: true }).catch(() => undefined)
    } else {
      entry.written.set(n, path)
    }
    if (isFirst && !entry.init) entry.initSource = entry.written.get(n) ?? null
  }

  // Deletes all but the last `HLS_KEPT_SEGMENTS` at or behind the furthest asked for.
  private async prune({ entry, n }: HlsSessionsPruneProps): Promise<void> {
    const furthest = Math.max(n, entry.run?.furthest ?? n)
    const paths = segmentsPastKeeping({ segments: entry.written.keys(), furthest })
      // The asked-for one is about to be read, and the init may still be cut from its source.
      .filter((k) => k !== n && entry.written.get(k) !== entry.initSource)
      .flatMap((k) => {
        const path = entry.written.get(k)
        entry.written.delete(k)
        return path == null ? [] : [path]
      })
    await Promise.all(paths.map((path) => rm(path, { force: true })))
  }

  // Lets an idle session's run and files go, keeping the session to resume.
  private rest(entry: Entry): void {
    if (this.held.isHeld(entry)) return
    this.enqueue({
      entry,
      work: async () => {
        await this.stopRun({ entry, reason: new RunReplaced() })
        entry.written.clear()
        entry.initSource = null
        await rm(entry.folder, { recursive: true, force: true })
      },
    }).catch((error: unknown) =>
      this.logger.warn(`Could not rest a stream session: ${messageOf(error)}`),
    )
  }

  // Forgets a session, kills its run and deletes its folder once ffmpeg is gone.
  private end(entry: Entry): void {
    if (!this.isKept(entry)) return
    this.entries.delete(entry.session.id)
    this.held.release(entry)
    entry.cancelTimers()
    entry.pass?.end()
    this.release(entry)
    const cleanup: Promise<void> = this.stopRun({ entry, reason: sessionEnded() })
      .then(() => rm(entry.folder, { recursive: true, force: true }))
      .catch((error: unknown) =>
        this.logger.warn(`Could not delete a stream's segments: ${messageOf(error)}`),
      )
      .finally(() => this.cleanups.delete(cleanup))
    this.cleanups.add(cleanup)
  }
}
