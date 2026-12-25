import { ScanControl } from '@/scanner/scanControl'
import { Inject, Injectable, Logger } from '@nestjs/common'
import {
  KIND_RULES,
  MEDIA_TYPES,
  type MediaType,
  SCAN_KINDS,
  SCAN_STATES,
  type ScanStatus,
  extensionsFor,
} from '@raven/core'
import { SERVER_CONFIG, type ServerConfig } from '@/config'
import { DatabaseService } from '@/db/database'
import { ServerEvents } from '@/events/serverEvents'
import { FfmpegInterruptedError } from '@/ffmpeg/ffmpegErrors'
import { FfmpegService } from '@/ffmpeg/ffmpegService'
import { type LibraryRecord, LibrariesRepository } from '@/libraries/librariesRepository'
import { MediaArtifacts } from '@/media/mediaArtifacts'
import { MediaIndex, type ProbeTarget } from '@/media/mediaIndex'
import { MetadataService } from '@/metadata/metadataService'
import { MusicIndexer } from '@/music/musicIndexer'
import { MusicRepository } from '@/music/musicRepository'
import { mapWithConcurrency } from '@/work/concurrency'
import { layoutsOf, withTitleRoots } from '@/scanner/layout'
import { type Reconciled, changesAnything, reconcile } from '@/scanner/reconcile'
import {
  type KnownStats,
  type WalkResult,
  isUnder,
  isWithin,
  outermost,
  walkVideos,
} from '@/scanner/walk'
import { ThumbnailService } from '@/thumbnails/thumbnailService'
import { messageOf } from '@shared/server'

const IDLE: ScanStatus = {
  state: SCAN_STATES.idle,
  kind: SCAN_KINDS.full,
  found: 0,
  processed: 0,
  startedAt: null,
  finishedAt: null,
  quickScannedAt: null,
  error: null,
}

const SCOPE_KINDS = { library: 'library', quick: 'quick', places: 'places' } as const

/**
 * Why a quick scan runs: a check on the watcher's timer, the scan on boot,
 * or one the admin asked for. A check shows in the status, and counts as a
 * quick scan, only once it finds something new, and leaves a file whose
 * probe timed out to a scan someone starts; one the admin asked for stays
 * under way until the new videos are matched.
 */
export const QUICK_SCAN_REASONS = { check: 'check', boot: 'boot', asked: 'asked' } as const

type QuickScanReason = (typeof QUICK_SCAN_REASONS)[keyof typeof QUICK_SCAN_REASONS]

// Quietest first: two scans waiting as one keep the louder reason.
const LOUDNESS: readonly QuickScanReason[] = [
  QUICK_SCAN_REASONS.check,
  QUICK_SCAN_REASONS.boot,
  QUICK_SCAN_REASONS.asked,
]

/**
 * What a scan looks at: every path of the library, reading every file (a
 * full scan); every path, reading only the files it does not know, and
 * those at `places` (a quick scan); or just the places that changed.
 */
export type Scope =
  | { kind: typeof SCOPE_KINDS.library }
  | { kind: typeof SCOPE_KINDS.quick; places: readonly string[]; reason: QuickScanReason }
  | { kind: typeof SCOPE_KINDS.places; places: readonly string[] }

type MergeScopesProps = { waiting: Scope | null; scope: Scope }

/**
 * Two scans waiting their turn, as one: a full scan covers anything, a
 * quick scan covers a refresh as long as it still reads the refresh's
 * places, and places add up.
 */
export const mergeScopes = ({ waiting, scope }: MergeScopesProps): Scope => {
  if (waiting == null) return scope
  if (waiting.kind === SCOPE_KINDS.library || scope.kind === SCOPE_KINDS.library) {
    return { kind: SCOPE_KINDS.library }
  }
  const places = outermost([...waiting.places, ...scope.places])
  const reasons = new Set(
    [waiting, scope].flatMap((each) => (each.kind === SCOPE_KINDS.quick ? [each.reason] : [])),
  )
  const reason = LOUDNESS.findLast((each) => reasons.has(each))
  if (reason != null) return { kind: SCOPE_KINDS.quick, places, reason }
  return { kind: SCOPE_KINDS.places, places }
}

type KnownOutsideProps = { indexed: ReadonlyMap<string, KnownStats>; places: readonly string[] }

/**
 * What a quick scan takes as read: the size and modification time the index
 * holds for a file, unless the file sits at one of the places a refresh
 * asked to read, where it is stat'ed as a refresh would.
 */
const knownOutside =
  ({ indexed, places }: KnownOutsideProps) =>
  (path: string): KnownStats | null =>
    places.some((place) => isUnder({ path, root: place })) ? null : (indexed.get(path) ?? null)

type InScopeProps = {
  path: string
  scope: Scope
  unreadable: ReadonlySet<string>
}

/**
 * Whether a scan of `scope` speaks for an indexed path. A full or quick
 * scan walks every path, so it speaks for everything, and files under a
 * path since dropped go too; a refresh only for its places. Nothing under a
 * place that could not be read is touched.
 */
const inScope = ({ path, scope, unreadable }: InScopeProps): boolean =>
  (scope.kind !== SCOPE_KINDS.places ||
    scope.places.some((place) => isUnder({ path, root: place }))) &&
  !isWithin({ path, places: unreadable })

// How many of the places a walk could not read its messages name.
const PLACES_NAMED = 3

// "/films/P, /films/Q and 9 more": the places a walk could not read, for a message.
const placesNamed = (places: readonly string[]): string => {
  const named = places.slice(0, PLACES_NAMED).join(', ')
  const rest = places.length - PLACES_NAMED
  return rest > 0 ? `${named} and ${rest} more` : named
}

type SummaryProps = {
  walk: WalkResult
  changes: Reconciled
  toProbe: readonly ProbeTarget[]
}

// What a scan found and did, for the log.
const summary = ({ walk, changes, toProbe }: SummaryProps): string =>
  `${walk.files.length} files, ${changes.added.length} added, ${changes.moved.length} moved, ${toProbe.length} probed, ${changes.gone.length} removed`

type UntilAbortedProps = {
  signal: AbortSignal
  until: Promise<void>
}

// Resolves when `until` does, or as soon as `signal` aborts, whichever is first.
const untilAborted = ({ signal, until }: UntilAbortedProps): Promise<void> =>
  new Promise((resolve) => {
    if (signal.aborted) return resolve()
    signal.addEventListener('abort', () => resolve(), { once: true })
    until.then(resolve, resolve)
  })

// A library's scan running now, what it covers, and what waits for it to finish.
type Slot = { running: Promise<void>; scope: Scope; next: Scope | null; abort: AbortController }

/**
 * Why a quick scan, a check or a refresh stopped early: a full scan was asked
 * for, which covers everything it would have done. The scan it gave way to
 * already holds the status, so the one stopped leaves the status alone.
 */
class ScanPreempted extends Error {
  constructor() {
    super('A full scan took over')
  }
}

const isPreempted = (signal: AbortSignal): boolean => signal.reason instanceof ScanPreempted

type ScannerServiceRefreshProps = { libraryId: number; places: readonly string[] }

type ScanPatch = Partial<ScanStatus>

type ScannerServiceUpdateProps = { libraryId: number; patch: ScanPatch }

type ScannerServiceRequestProps = { libraryId: number; scope: Scope }

type ScannerServiceRequestQuickScanProps = { libraryId: number; reason: QuickScanReason }

type ScannerServiceStartProps = { libraryId: number; scope: Scope }

type ScannerServiceRunProps = {
  libraryId: number
  scope: Scope
  signal: AbortSignal
}

type ScannerServiceFinishFullScanProps = {
  library: LibraryRecord
  error: string | null
}

type ScopeKind = Scope['kind']

type ScopeOfKind = { [K in ScopeKind]: Extract<Scope, { kind: K }> }

type ScanReportProps<K extends ScopeKind> = {
  library: LibraryRecord
  scope: ScopeOfKind[K]
  signal: AbortSignal
}

type ScannerServiceReportForProps<K extends ScopeKind> = ScanReportProps<K> & { kind: K }

// What a scan found once it reindexed, and whether any of it is new.
type ScanFound = {
  walk: WalkResult
  changes: Reconciled
  toProbe: readonly ProbeTarget[]
  isNew: boolean
}

/**
 * How a kind of scan tells the status and the log what it does, and where
 * it stops: a full scan reports everything, a quick scan its progress (a
 * check only once it finds something new), and a refresh only the log.
 */
type ScanReport = {
  // Whether a file whose probe timed out last time is probed again; a check leaves it to a scan someone starts.
  shouldRetryUnprobed: boolean
  // Whether the probe and the matching run even when nothing is new.
  shouldAlwaysProbe: boolean
  // Before the walk.
  begin: () => void
  onFound?: (count: number) => void
  // Told what the walk found; false stops the scan there.
  found: (found: ScanFound) => boolean
  onProbed: () => void
  // The scan ran to its end uncancelled.
  finish: (found: ScanFound) => Promise<void> | void
  // A cancel, or a full scan taking over, stopped it.
  cancelled: () => void
  failed: (error: unknown) => void
  // Last, however the scan ended.
  settle: () => void
}

type ScanReports = { [K in ScopeKind]: (props: ScanReportProps<K>) => ScanReport }

// A library's scan state: its live status, if read, and the scan running now, if any.
type LibraryScan = { status: ScanStatus | null; slot: Slot | null }

type ScannerServiceSetScanProps = { libraryId: number; patch: Partial<LibraryScan> }

type ScannerServiceReindexProps = {
  library: LibraryRecord
  scope: Scope
  // Aborted by a cancel: the walk ends and nothing is written.
  signal: AbortSignal
  // A full scan's count of videos found while it walks; a refresh keeps the status as it is.
  onFound?: (count: number) => void
}

type ScannerServiceProbeProps = {
  libraryId: number
  // What the library's files are: videos go to ffprobe, audio files to the music indexer.
  media: MediaType
  toProbe: readonly ProbeTarget[]
  // Aborted by a cancel: the files not yet started stay unprobed, for the next scan.
  signal: AbortSignal
  onProbed: () => void
}

type ScannerServiceProbeOneProps = {
  libraryId: number
  media: MediaType
  id: number
  path: string
}

// What a reindex found and filed.
type Reindexed = {
  walk: WalkResult
  changes: Reconciled
  toProbe: ProbeTarget[]
  // What the library's files are, as its type says at the moment they are filed.
  media: MediaType
}

/**
 * Indexes a library: walks its paths, adds new files, follows renamed and
 * moved ones, re-probes replaced ones, drops deleted ones, hands every
 * freshly probed file to the thumbnail queue, and the library to metadata
 * for matching. Scans are incremental (an unchanged size and mtime skips
 * ffprobe). A full scan reads every file and runs only when asked: Rescan,
 * a new library, or a change of its folders. A quick scan, on boot or when
 * asked, reads only the folders and the files it does not know, so it
 * takes in new, renamed and deleted files at a fraction of the cost, never
 * taking over the scan status; a file replaced under its name waits for a
 * full scan. A refresh looks only at the places the watcher saw change, and
 * a check (the watcher's timer, for a library no watch hears of) is a quick
 * scan that keeps out of sight until it finds something.
 */
@Injectable()
export class ScannerService {
  private readonly logger = new Logger(ScannerService.name)
  private readonly libraryScans = new Map<number, LibraryScan>()

  // How each kind of scan reports, by the kind of scope it covers.
  private readonly scanReports: ScanReports = {
    [SCOPE_KINDS.library]: (props) => this.fullScanReport(props),
    [SCOPE_KINDS.quick]: (props) => this.quickScanReport(props),
    [SCOPE_KINDS.places]: (props) => this.refreshReport(props),
  }

  constructor(
    @Inject(SERVER_CONFIG) private readonly config: ServerConfig,
    @Inject(LibrariesRepository) private readonly libraries: LibrariesRepository,
    @Inject(MediaIndex) private readonly index: MediaIndex,
    @Inject(MediaArtifacts) private readonly artifacts: MediaArtifacts,
    @Inject(ServerEvents) private readonly events: ServerEvents,
    @Inject(FfmpegService) private readonly ffmpeg: FfmpegService,
    @Inject(ThumbnailService) private readonly thumbnails: ThumbnailService,
    @Inject(MetadataService) private readonly metadata: MetadataService,
    @Inject(MusicIndexer) private readonly music: MusicIndexer,
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(ScanControl) private readonly scans: ScanControl,
    @Inject(MusicRepository) private readonly albums: MusicRepository,
  ) {}

  // The scans on boot, a library each, as steps of the work on boot (`BootSteps`), so the server listens first.
  bootSteps(): ReadonlyArray<() => void> {
    if (!this.config.scanOnStart) return []
    return this.libraries.list().map((library) => () => this.quickScan(library.id))
  }

  // The library's live status; before anything has run this process, what its record remembers.
  status(libraryId: number): ScanStatus {
    const live = this.libraryScans.get(libraryId)?.status ?? null
    if (live) return live
    const { fullScannedAt, quickScannedAt } = this.libraries.scanTimes(libraryId)
    const remembered: ScanStatus = { ...IDLE, finishedAt: fullScannedAt, quickScannedAt }
    this.setScan({ libraryId, patch: { status: remembered } })
    return remembered
  }

  // The scan running now in the library, or null when none is.
  private slotOf(libraryId: number): Slot | null {
    return this.libraryScans.get(libraryId)?.slot ?? null
  }

  // Changes what is kept of a library's scan; one with neither a status nor a slot is forgotten.
  private setScan({ libraryId, patch }: ScannerServiceSetScanProps): void {
    const scan = { status: null, slot: null, ...this.libraryScans.get(libraryId), ...patch }
    if (scan.status === null && scan.slot === null) this.libraryScans.delete(libraryId)
    else this.libraryScans.set(libraryId, scan)
  }

  // Starts a full scan, taking over from any other kind under way (see `request`), and returns the status.
  scan(libraryId: number): ScanStatus {
    this.request({ libraryId, scope: { kind: SCOPE_KINDS.library } })
    return this.status(libraryId)
  }

  // Starts a quick scan, or queues one behind the scan under way.
  quickScan(libraryId: number): void {
    this.requestQuickScan({ libraryId, reason: QUICK_SCAN_REASONS.boot })
  }

  // A quiet quick scan, or one queued behind the scan under way: see `QUICK_SCAN_REASONS`.
  checkForChanges(libraryId: number): void {
    this.requestQuickScan({ libraryId, reason: QUICK_SCAN_REASONS.check })
  }

  /**
   * A quick scan the admin asked for: it shows its progress through the
   * matching of the videos it added, and returns the status.
   */
  quickScanNow(libraryId: number): ScanStatus {
    this.requestQuickScan({ libraryId, reason: QUICK_SCAN_REASONS.asked })
    return this.status(libraryId)
  }

  private requestQuickScan({ libraryId, reason }: ScannerServiceRequestQuickScanProps): void {
    this.request({ libraryId, scope: { kind: SCOPE_KINDS.quick, places: [], reason } })
  }

  // Looks again at just the places that changed, after any scan of the library under way.
  refresh({ libraryId, places }: ScannerServiceRefreshProps): void {
    this.request({ libraryId, scope: { kind: SCOPE_KINDS.places, places: outermost(places) } })
  }

  // Resolves once the library has no scan running or waiting.
  async whenIdle(libraryId: number): Promise<void> {
    const slot = this.slotOf(libraryId)
    if (!slot) return
    await slot.running
    return this.whenIdle(libraryId)
  }

  forget(libraryId: number): void {
    this.setScan({ libraryId, patch: { status: null } })
  }

  private update({ libraryId, patch }: ScannerServiceUpdateProps): void {
    this.setScan({ libraryId, patch: { status: { ...this.status(libraryId), ...patch } } })
  }

  /**
   * A library scans one thing at a time. An idle one starts at once, so its
   * status says scanning straight away; a busy one keeps the request for
   * after, merged with whatever else waits. A full scan does not wait behind
   * a quick scan, a check or a refresh: it covers all they would do, so the
   * one under way stops at its next step, and the status says a full scan
   * from the moment it is asked for.
   */
  private request({ libraryId, scope }: ScannerServiceRequestProps): void {
    if (this.scans.isStopped) return
    const slot = this.slotOf(libraryId)
    if (!slot) return this.start({ libraryId, scope })
    slot.next = mergeScopes({ waiting: slot.next, scope })
    if (scope.kind === SCOPE_KINDS.library && slot.scope.kind !== SCOPE_KINDS.library) {
      slot.abort.abort(new ScanPreempted())
      this.beginFullScan(libraryId)
    }
  }

  // A full scan's status as it begins: walking, nothing found yet.
  private beginFullScan(libraryId: number): void {
    this.update({
      libraryId,
      patch: {
        state: SCAN_STATES.walking,
        kind: SCAN_KINDS.full,
        found: 0,
        processed: 0,
        startedAt: new Date().toISOString(),
        finishedAt: null,
        error: null,
      },
    })
  }

  private start({ libraryId, scope }: ScannerServiceStartProps): void {
    const abort = new AbortController()
    const running = this.run({
      libraryId,
      scope,
      signal: AbortSignal.any([abort.signal, this.scans.signal]),
    })
      .catch((error: unknown) => this.logger.error(`Scan failed: ${messageOf(error)}`))
      .then(() => this.startNext(libraryId))
    this.setScan({ libraryId, patch: { slot: { running, scope, next: null, abort } } })
  }

  /**
   * Stops the scan running now and drops the one waiting behind it. The walk
   * and the probes end at their next step, so the status says scanning until
   * they have; a full scan leaves its last finished time as it was. A full
   * scan that took over and has yet to begin has no run of its own to say it
   * stopped, so its status goes back at once to what the library's record
   * remembers; the scan it took over from no longer reports.
   */
  cancel(libraryId: number): ScanStatus {
    const slot = this.slotOf(libraryId)
    if (slot) {
      slot.next = null
      slot.abort.abort()
      if (isPreempted(slot.abort.signal)) this.setScan({ libraryId, patch: { status: null } })
    }
    return this.status(libraryId)
  }

  // The scan that waited, if any, now takes its turn.
  private startNext(libraryId: number): void {
    const next = this.slotOf(libraryId)?.next ?? null
    if (next && !this.scans.isStopped) this.start({ libraryId, scope: next })
    else this.setScan({ libraryId, patch: { slot: null } })
  }

  private async run({ libraryId, scope, signal }: ScannerServiceRunProps): Promise<void> {
    const library = this.libraries.get(libraryId)
    if (!library) return
    const report = this.reportFor({ kind: scope.kind, library, scope, signal })
    report.begin()
    try {
      const reindexed = await this.reindex({ library, scope, signal, onFound: report.onFound })
      const { walk, changes, media } = reindexed
      const retried = new Set(changes.unprobed.map(({ id }) => id))
      const toProbe = report.shouldRetryUnprobed
        ? reindexed.toProbe
        : reindexed.toProbe.filter(({ id }) => !retried.has(id))
      const found = {
        walk,
        changes,
        toProbe,
        isNew: changesAnything(changes) || toProbe.length > 0,
      }
      if (!report.found(found)) return
      if (found.isNew || report.shouldAlwaysProbe) {
        await this.probeAndMatch({
          libraryId: library.id,
          media,
          toProbe,
          signal,
          onProbed: report.onProbed,
        })
      }
      if (signal.aborted) return report.cancelled()
      await report.finish(found)
    } catch (error) {
      if (signal.aborted) return report.cancelled()
      report.failed(error)
    } finally {
      report.settle()
    }
  }

  // The report for a scan of `scope`, from `scanReports`.
  private reportFor<K extends ScopeKind>({
    kind,
    ...props
  }: ScannerServiceReportForProps<K>): ScanReport {
    const reportOf: ScanReports[K] = this.scanReports[kind]
    return reportOf(props)
  }

  // A full scan: everything under the library's paths, its progress and outcome in the status.
  private fullScanReport({ library }: ScanReportProps<typeof SCOPE_KINDS.library>): ScanReport {
    const libraryId = library.id
    return {
      shouldRetryUnprobed: true,
      shouldAlwaysProbe: true,
      begin: () => {
        this.music.resetFolderCovers()
        this.beginFullScan(libraryId)
      },
      onFound: (count) =>
        this.update({ libraryId, patch: { found: this.status(libraryId).found + count } }),
      found: ({ walk, toProbe }) => {
        this.update({
          libraryId,
          patch: {
            state: SCAN_STATES.indexing,
            found: walk.files.length,
            processed: walk.files.length - toProbe.length,
          },
        })
        return true
      },
      onProbed: () =>
        this.update({ libraryId, patch: { processed: this.status(libraryId).processed + 1 } }),
      finish: ({ walk, changes, toProbe }) => {
        // Thumbnails that timed out on an earlier pass get another go.
        this.thumbnails.retryPending()
        this.finishFullScan({
          library,
          error:
            walk.unreadable.length > 0 ? `Could not read ${placesNamed(walk.unreadable)}.` : null,
        })
        this.logger.log(`Scanned "${library.name}": ${summary({ walk, changes, toProbe })}`)
      },
      cancelled: () => this.cancelFullScan(library),
      failed: (error) => {
        this.finishFullScan({ library, error: messageOf(error) })
        this.logger.error(`Scan of "${library.name}" failed: ${messageOf(error)}`)
      },
      settle: () => undefined,
    }
  }

  // A full scan the admin stopped: idle again, with the last finished scan's time and no error.
  private cancelFullScan(library: LibraryRecord): void {
    this.update({
      libraryId: library.id,
      patch: {
        state: SCAN_STATES.idle,
        finishedAt: this.libraries.scanTimes(library.id).fullScannedAt,
        error: null,
      },
    })
    this.logger.log(`Scan of "${library.name}" cancelled`)
  }

  // The full scan is over: its end is remembered, so a restart still says when it was.
  private finishFullScan({ library, error }: ScannerServiceFinishFullScanProps): void {
    const at = new Date().toISOString()
    this.libraries.markFullScan({ id: library.id, at })
    this.update({
      libraryId: library.id,
      patch: { state: SCAN_STATES.idle, finishedAt: at, error },
    })
  }

  /**
   * A quick scan: every path, reading only the files the index does not
   * know, and those at `places`. The status keeps the last full scan's
   * progress and outcome; only its quick scan time moves on. A quiet one
   * takes the status, and the time, only once it finds something new.
   */
  private quickScanReport({
    library,
    scope,
    signal,
  }: ScanReportProps<typeof SCOPE_KINDS.quick>): ScanReport {
    const libraryId = library.id
    const { reason } = scope
    const isQuiet = reason === QUICK_SCAN_REASONS.check
    // Once a full scan has taken over, the status is its own.
    const report = (patch: ScanPatch) => {
      if (!isPreempted(signal)) this.update({ libraryId, patch })
    }
    const begin = () =>
      report({
        state: SCAN_STATES.walking,
        kind: SCAN_KINDS.quick,
        found: 0,
        processed: 0,
        startedAt: new Date().toISOString(),
        error: null,
      })
    return {
      shouldRetryUnprobed: !isQuiet,
      shouldAlwaysProbe: false,
      begin: () => {
        if (!isQuiet) begin()
      },
      onFound: (count) => {
        if (isQuiet) return
        report({ found: this.status(libraryId).found + count })
      },
      found: ({ walk, toProbe, isNew }) => {
        if (isQuiet) {
          if (!isNew) return false
          begin()
        }
        report({
          state: SCAN_STATES.indexing,
          found: walk.files.length,
          processed: walk.files.length - toProbe.length,
        })
        return true
      },
      onProbed: () => report({ processed: this.status(libraryId).processed + 1 }),
      finish: async ({ walk, changes, toProbe, isNew }) => {
        // A place it could not read (a share that is down) leaves the scan unfinished, so the time stands.
        if (walk.unreadable.length > 0) {
          this.logger.warn(
            `Quick scan of "${library.name}" could not read ${placesNamed(walk.unreadable)}`,
          )
          return
        }
        if (isNew && reason === QUICK_SCAN_REASONS.asked) {
          report({ state: SCAN_STATES.matching })
          await untilAborted({ signal, until: this.metadata.whenIdle() })
          if (signal.aborted) return
        }
        const at = new Date().toISOString()
        this.libraries.markQuickScan({ id: libraryId, at })
        this.update({ libraryId, patch: { quickScannedAt: at } })
        this.logger.log(`Quick scan of "${library.name}": ${summary({ walk, changes, toProbe })}`)
      },
      // A cancelled scan did not finish, so its time stands.
      cancelled: () => undefined,
      failed: (error) =>
        this.logger.warn(`Quick scan of "${library.name}" failed: ${messageOf(error)}`),
      settle: () => report({ state: SCAN_STATES.idle }),
    }
  }

  /**
   * A refresh: just the places that changed, leaving the status to the last
   * full scan. Most refreshes are a subtitle or a poster written beside a
   * video, and change nothing.
   */
  private refreshReport({ library }: ScanReportProps<typeof SCOPE_KINDS.places>): ScanReport {
    return {
      shouldRetryUnprobed: true,
      shouldAlwaysProbe: false,
      begin: () => undefined,
      found: ({ isNew }) => isNew,
      onProbed: () => undefined,
      finish: ({ walk, changes, toProbe }) =>
        this.logger.log(`Refreshed "${library.name}": ${summary({ walk, changes, toProbe })}`),
      cancelled: () => undefined,
      failed: (error) =>
        this.logger.warn(`Refresh of "${library.name}" failed: ${messageOf(error)}`),
      settle: () => undefined,
    }
  }

  /**
   * Brings the index in line with the disk over `scope` in one write, and
   * the planner's statistics with it, then forgets what was kept of the
   * files that went, and tells clients when it changed. The rows go first,
   * so a failed write leaves no row pointing at a thumbnail that was
   * already deleted.
   */
  private async reindex({
    library,
    scope,
    signal,
    onFound,
  }: ScannerServiceReindexProps): Promise<Reindexed> {
    const indexed = this.index.forLibrary(library.id)
    const walk = await walkVideos({
      roots: library.paths,
      extensions: extensionsFor(library.settings.kind),
      places: scope.kind === SCOPE_KINDS.places ? scope.places : library.paths,
      signal,
      onFound,
      known:
        scope.kind === SCOPE_KINDS.quick
          ? knownOutside({ indexed, places: scope.places })
          : undefined,
    })
    signal.throwIfAborted()
    const unreadable = new Set(walk.unreadable)
    const known = new Map(
      Array.from(indexed).filter(([path]) => inScope({ path, scope, unreadable })),
    )
    /**
     * A layout or type change can land during the walk; what follows is
     * synchronous, so the settings read here are the ones the files are filed under.
     */
    const { kind, folderLayout } = this.libraries.get(library.id)?.settings ?? library.settings
    /**
     * Each file is filed under the folder its titles sit in, a letter folder
     * or a group folder when its path has one, before anything reads it.
     */
    const changes = reconcile({
      known,
      found: withTitleRoots({ files: walk.files, kind, layout: folderLayout }),
    })
    if (scope.kind === SCOPE_KINDS.library) {
      this.libraries.saveLayouts({
        id: library.id,
        layouts: layoutsOf({
          roots: library.paths.filter((path) => !unreadable.has(path)),
          files: walk.files,
          kind,
          layout: folderLayout,
        }),
      })
    }
    const toProbe = this.index.apply({
      libraryId: library.id,
      kind,
      changes,
    })
    // Probing what was added can take hours on a first scan, too long for the planner to wait.
    if (changesAnything(changes)) this.database.refreshStatistics()
    await this.artifacts.discard(changes.gone)
    if (changesAnything(changes)) this.events.libraryChanged(library.id)
    const media = KIND_RULES[kind].media
    if (scope.kind === SCOPE_KINDS.library && media === MEDIA_TYPES.audio) {
      const current = this.index.forLibrary(library.id)
      const audioFiles = walk.files.flatMap(({ path }) => {
        const file = current.get(path)
        return file === undefined ? [] : [{ id: file.id, path }]
      })
      return { walk, changes, toProbe: audioFiles, media }
    }
    return { walk, changes, toProbe, media }
  }

  // A video goes to ffprobe and the thumbnail queue; an audio file to the music indexer, which grabs no frame.
  private async probeOne({
    libraryId,
    media,
    id,
    path,
  }: ScannerServiceProbeOneProps): Promise<void> {
    switch (media) {
      case MEDIA_TYPES.video: {
        const { probe, tracks, chapters } = await this.ffmpeg.probeFile(path)
        this.index.saveProbe({ id, probe, tracks, chapters })
        this.thumbnails.enqueue(id)
        return
      }
      case MEDIA_TYPES.audio:
        return this.music.index({ id, libraryId, path })
      default: {
        const unknown: never = media
        return unknown
      }
    }
  }

  /**
   * Probes the files and queues the library's matching around it: a video
   * library's before, since matching films needs only names, so new files
   * are matched while they are probed; an audio library's after, since its
   * albums come from the tags the probe reads. The files that went are
   * cleared up by the pass either way.
   */
  private async probeAndMatch(props: ScannerServiceProbeProps): Promise<void> {
    switch (props.media) {
      case MEDIA_TYPES.video:
        this.metadata.enqueue(props.libraryId)
        return this.probe(props)
      case MEDIA_TYPES.audio:
        await this.probe(props)
        // The albums the files moved out of go once all are read, cancelled or not.
        this.albums.prune()
        // A cancelled scan leaves its albums pending for the next one.
        if (!props.signal.aborted) this.metadata.enqueue(props.libraryId)
        return
      default: {
        const unknown: never = props.media
        return unknown
      }
    }
  }

  // Probes each file a few at a time. An interrupted run leaves its file unprobed, for the next scan.
  private async probe({
    libraryId,
    media,
    toProbe,
    signal,
    onProbed,
  }: ScannerServiceProbeProps): Promise<void> {
    await mapWithConcurrency({
      items: toProbe,
      limit: this.config.probeConcurrency,
      fn: async ({ id, path }) => {
        if (signal.aborted) return
        try {
          await this.probeOne({ libraryId, media, id, path })
        } catch (error) {
          if (!(error instanceof FfmpegInterruptedError)) {
            this.index.saveProbeError({ id, error: messageOf(error) })
          }
          this.logger.warn(`Could not probe ${path}: ${messageOf(error)}`)
        }
        onProbed()
      },
    })
  }
}
