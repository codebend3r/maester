import { Inject, Injectable, Logger } from '@nestjs/common'
import {
  type MemberRequest,
  type TitleHolding,
  type TitleRequest,
  type TitleRequestAsk,
  type TitleRequests,
  isMatchItemType,
  isShownStatus,
  ITEM_TYPES,
  type MatchItemType,
  type RequestBudget,
  requestKeyOf,
  sentStatusOf,
  SHOWN_STATUSES,
  type ShownStatus,
} from '@raven/core'
import { CLOCK, type Clock, utcDayOf } from '@/clock'
import { SERVER_CONFIG, type ServerConfig } from '@/config'
import { DatabaseService } from '@/db/database'
import { errorMessage } from '@/errorMessage'
import type { AccountKey, ByAccount } from '@/media/viewingAccountKeys'
import {
  ARR_ERROR_KINDS,
  ArrClient,
  ArrError,
  type ArrHolding,
  type ArrTitle,
} from '@/requests/arrClient'
import { FreshReads } from '@/freshReads'
import { letterFolderOf } from '@/requests/letterFolders'
import { statusOf } from '@/requests/requestStatus'

// How far back an account's requests count against its budget.
export const BUDGET_WINDOW_MS = 24 * 60 * 60 * 1000

// How long a status read from an arr stands before a list asks the arr again.
export const STATUS_FRESH_MS = 30_000

// How long the titles an arr holds are kept before the arr is asked for them all again.
export const HOLDINGS_FRESH_MS = 5 * 60 * 1000

// How often the requests nothing could be found for are read again, and searched for once they are out.
export const SWEEP_MS = 3 * 60 * 60 * 1000

/**
 * The statuses a sweep reads again: a search last seen running, which may
 * since have found nothing, nothing found yet, or not out yet.
 */
const SWEPT_STATUSES: ReadonlySet<ShownStatus> = new Set([
  SHOWN_STATUSES.searching,
  SHOWN_STATUSES.notDownloadable,
  SHOWN_STATUSES.awaitingRelease,
])

// How many titles' reads of an arr are kept before the oldest go.
const HELD_READS = 10_000

// How many lists of an arr's holdings are kept: one for each arr, of the day they were read on.
const HELD_LISTS = 2

// The only resolution a requested title may download at; a profile that allows any other is refused.
const REQUEST_RESOLUTION = 1080

// What a refusal says of a title its arr holds already: it downloads once it can, so nobody needs to ask.
const HELD_ALREADY = 'The downloader holds this title already, so it downloads once a copy turns up'

// A request the rules refuse: someone asked for the title already, its arr holds it, or the account's budget is spent.
export class RequestRefusal extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'RequestRefusal'
  }
}

// A request's row, as SQLite hands it back.
type RequestRow = {
  type: string
  tmdb_id: string
  account_id: string
  title: string
  requested_at: string
  arr_id: number | null
  command_id: number | null
  status: string
  // The library's item for the title, joined from `items`; null while no library holds it.
  library_item_id: number | null
}

/**
 * A row whose type and status the contract's guards have read. The status
 * column keeps the shown status, `awaitingRelease` included, which goes out
 * as `notDownloadable` with its flag.
 */
type KeptRequest = Omit<RequestRow, 'type' | 'status'> & {
  type: MatchItemType
  status: ShownStatus
}

const keptOf = (row: RequestRow): KeptRequest | null =>
  isMatchItemType(row.type) && isShownStatus(row.status)
    ? { ...row, type: row.type, status: row.status }
    : null

// Who is asking: their account, and whether no budget holds their requests, as for whoever manages raven.
type Caller = { account: AccountKey; isUnlimited: boolean }

type ListProps = Caller

type EveryoneProps = { account: AccountKey }

type RequestProps = Caller & { ask: TitleRequestAsk }

type ViewOfProps = { row: KeptRequest; account: AccountKey }

type BudgetOfProps = Caller & { now: number }

type ReserveProps = RequestProps & { now: number }

type FinishProps = { ask: TitleRequestAsk; title: string; arrId: number; commandId: number }

type ReadStatusProps = { row: KeptRequest; arrId: number }

type KeepStatusProps = { row: KeptRequest; status: ShownStatus }

type RecheckProps = { row: KeptRequest; arrId: number }

type SearchedParams = TitleKeyParams & { commandId: number; status: string }

type AddToProps = { type: MatchItemType; found: ArrTitle }

// The holding of a title its arr does not hold, or whose kind is off.
const NOT_HELD = { status: null } as const satisfies TitleHolding

// The statement parameters naming one request: its title's type and TMDB id.
type TitleKeyParams = { type: string; tmdbId: string }

type StatusParams = TitleKeyParams & { status: string }

type SinceParams = ByAccount & { since: string }

type RequestedAtRow = { requested_at: string }

type TakenRow = { tmdb_id: string }

type InsertParams = ByAccount & TitleKeyParams & { at: string; status: string }

type FinishParams = TitleKeyParams & { title: string; arrId: number; commandId: number }

const viewOf = ({ row, account }: ViewOfProps): TitleRequest => ({
  type: row.type,
  tmdbId: row.tmdb_id,
  title: row.title,
  ...sentStatusOf(row.status),
  requestedAt: row.requested_at,
  isMine: row.account_id === account,
  isHeld: false,
  libraryItemId: row.library_item_id,
})

// Newest first, as the list is sent.
const byNewest = (a: TitleRequest, b: TitleRequest): number =>
  Date.parse(b.requestedAt) - Date.parse(a.requestedAt)

type LibraryItemRow = { id: number }

type HeldViewOfProps = { type: MatchItemType; holding: ArrHolding }

type Everything = { rows: KeptRequest[]; held: TitleRequest[] }

/**
 * Coming soon's requests. One request covers everyone, so a title is asked
 * for once; each account may ask for `dailyLimit` in any 24 hours, but
 * whoever manages raven as often as they like. A request
 * goes to Sonarr for a show and Radarr for a movie, filed under the
 * library's letter folder, and where it stands is read back from that arr.
 */
@Injectable()
export class DownloadRequests {
  private readonly log = new Logger(DownloadRequests.name)
  // Each request's status read from its arr, at most once every `STATUS_FRESH_MS`.
  private readonly statusReads: FreshReads<void>
  // Each title's holding as its arr answered it, at most once every `STATUS_FRESH_MS`.
  private readonly holdingReads: FreshReads<TitleHolding>
  // Each arr's held titles still to come, at most once every `HOLDINGS_FRESH_MS`.
  private readonly holdingLists: FreshReads<ArrHolding[]>
  /**
   * Each arr's root folders, as last read. Radarr works out every folder's
   * free space to answer, which on a busy NAS outlasts the call's timeout,
   * so a request reads them only when none are kept or its folder is
   * missing, and each sweep reads them again.
   */
  private readonly rootFolders = new Map<MatchItemType, string[]>()

  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(ArrClient) private readonly arrs: ArrClient,
    @Inject(SERVER_CONFIG) private readonly config: ServerConfig,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {
    this.statusReads = new FreshReads({ clock, freshMs: STATUS_FRESH_MS, most: HELD_READS })
    this.holdingReads = new FreshReads({ clock, freshMs: STATUS_FRESH_MS, most: HELD_READS })
    this.holdingLists = new FreshReads({ clock, freshMs: HOLDINGS_FRESH_MS, most: HELD_LISTS })
  }

  private get db() {
    return this.database.db
  }

  // `YYYY-MM-DD`, the day it is now on the server's clock, in UTC.
  private today(): string {
    return utcDayOf(this.clock.now())
  }

  private rows(): KeptRequest[] {
    return this.db
      .prepare<[], RequestRow>(
        `SELECT requests.*, items.id AS library_item_id
           FROM download_requests AS requests
           LEFT JOIN items ON items.type = requests.type AND items.tmdb_id = requests.tmdb_id
          ORDER BY requests.requested_at DESC`,
      )
      .all()
      .map(keptOf)
      .filter((row): row is KeptRequest => row !== null)
  }

  private budgetOf({ account, isUnlimited, now }: BudgetOfProps): RequestBudget {
    const limit = this.config.requests.dailyLimit
    // Whoever manages raven is never out of requests, so theirs are not counted.
    if (isUnlimited) return { limit, left: limit, nextAt: null, isUnlimited: true }
    const since = new Date(now - BUDGET_WINDOW_MS).toISOString()
    const times = this.db
      .prepare<SinceParams, RequestedAtRow>(
        `SELECT requested_at FROM download_requests
          WHERE account_id = @account AND requested_at > @since
          ORDER BY requested_at`,
      )
      .all({ account, since })
      .map((row) => row.requested_at)
    const left = Math.max(0, limit - times.length)
    const oldest = times[0]
    const nextAt =
      left > 0 || oldest === undefined
        ? null
        : new Date(Date.parse(oldest) + BUDGET_WINDOW_MS).toISOString()
    return { limit, left, nextAt, isUnlimited: false }
  }

  /**
   * Every request with its status read again where it is stale, then the
   * titles still to come an arr holds that nobody asked for, newest first;
   * the caller's budget, and which kinds are on.
   */
  async list({ account, isUnlimited }: ListProps): Promise<TitleRequests> {
    const { rows, held } = await this.everything()
    return {
      requests: [...rows.map((row) => viewOf({ row, account })), ...held].toSorted(byNewest),
      budget: this.budgetOf({ account, isUnlimited, now: this.clock.now() }),
      kinds: {
        [ITEM_TYPES.movie]: this.arrs.isOn(ITEM_TYPES.movie),
        [ITEM_TYPES.show]: this.arrs.isOn(ITEM_TYPES.show),
      },
    }
  }

  /**
   * What `list` answers, each with whose it was: the account that asked, or
   * null for a title its arr holds that nobody asked for. The owner's read.
   */
  async everyone({ account }: EveryoneProps): Promise<MemberRequest[]> {
    const { rows, held } = await this.everything()
    return [
      ...rows.map((row) => ({ ...viewOf({ row, account }), requestedBy: row.account_id })),
      ...held.map((title) => ({ ...title, requestedBy: null })),
    ].toSorted(byNewest)
  }

  // Every request's row, its status read again where it is stale, and the titles still to come an arr holds that none of them asked for.
  private async everything(): Promise<Everything> {
    const [held] = await Promise.all([
      this.held(),
      Promise.all(this.rows().map((row) => this.refresh(row))),
    ])
    const rows = this.rows()
    const asked = new Set(rows.map((row) => requestKeyOf({ type: row.type, tmdbId: row.tmdb_id })))
    return { rows, held: held.filter((title) => !asked.has(requestKeyOf(title))) }
  }

  // The titles still to come each arr holds, as requests nobody made; an arr that is off or fails holds none.
  private async held(): Promise<TitleRequest[]> {
    const from = this.today()
    const lists = await Promise.all(
      [ITEM_TYPES.movie, ITEM_TYPES.show]
        .filter((type) => this.arrs.isOn(type))
        .map((type) =>
          this.holdingLists
            .read({ key: `${type}|${from}`, read: () => this.arrs.holdings({ type, from }) })
            .then((holdings) => holdings.map((holding) => this.heldViewOf({ type, holding })))
            .catch((error: unknown) => {
              this.log.warn(
                `Left out the titles the ${type} downloader holds: ${errorMessage(error)}`,
              )
              return []
            }),
        ),
    )
    return lists.flat()
  }

  private heldViewOf({ type, holding }: HeldViewOfProps): TitleRequest {
    const item = this.db
      .prepare<TitleKeyParams, LibraryItemRow>(
        'SELECT id FROM items WHERE type = @type AND tmdb_id = @tmdbId',
      )
      .get({ type, tmdbId: holding.tmdbId })
    return {
      type,
      tmdbId: holding.tmdbId,
      title: holding.title,
      ...sentStatusOf(statusOf({ progress: holding.progress, isSearching: false })),
      requestedAt: holding.addedAt,
      isMine: false,
      isHeld: true,
      libraryItemId: item?.id ?? null,
    }
  }

  // Reads a request's status from its arr unless it was read in the last `STATUS_FRESH_MS`; an arr that fails keeps the last one.
  private refresh(row: KeptRequest): Promise<void> {
    if (row.arr_id === null || !this.arrs.isOn(row.type)) return Promise.resolve()
    const arrId = row.arr_id
    return this.statusReads.read({
      key: requestKeyOf({ type: row.type, tmdbId: row.tmdb_id }),
      read: () =>
        this.readStatus({ row, arrId })
          .then((status) => this.keepStatus({ row, status }))
          .catch((error: unknown) => {
            this.log.warn(`Kept the last status of a request: ${errorMessage(error)}`)
          }),
    })
  }

  private keepStatus({ row, status }: KeepStatusProps): void {
    this.db
      .prepare<StatusParams>(
        'UPDATE download_requests SET status = @status WHERE type = @type AND tmdb_id = @tmdbId',
      )
      .run({ type: row.type, tmdbId: row.tmdb_id, status })
  }

  private async readStatus({ row, arrId }: ReadStatusProps): Promise<ShownStatus> {
    const [progress, isSearching] = await Promise.all([
      this.arrs.progress({ type: row.type, arrId, today: this.today() }),
      row.command_id === null
        ? Promise.resolve(false)
        : this.arrs.isCommandRunning({ type: row.type, commandId: row.command_id }),
    ])
    return statusOf({ progress, isSearching })
  }

  // Whether the title's arr holds it already, and where it stands there; read at most once every `STATUS_FRESH_MS`.
  holding(ask: TitleRequestAsk): Promise<TitleHolding> {
    if (!this.arrs.isOn(ask.type)) return Promise.resolve(NOT_HELD)
    return this.holdingReads.read({ key: requestKeyOf(ask), read: () => this.readHolding(ask) })
  }

  private async readHolding(ask: TitleRequestAsk): Promise<TitleHolding> {
    const arrId = await this.arrs.heldId(ask)
    if (arrId === null) return NOT_HELD
    const progress = await this.arrs.progress({ type: ask.type, arrId, today: this.today() })
    return sentStatusOf(statusOf({ progress, isSearching: false }))
  }

  /**
   * Asks the title's arr to download it for everyone. The budget and the one
   * request per title are settled in one transaction before the arr is
   * called, so two members asking at once get one request; if the arr then
   * fails, the request is taken back and spends nothing.
   */
  async request({ account, isUnlimited, ask }: RequestProps): Promise<TitleRequest> {
    if (!this.arrs.isOn(ask.type)) {
      throw new ArrError({
        kind: ARR_ERROR_KINDS.off,
        message: `Requests for a ${ask.type} are off`,
      })
    }
    this.reserve({ account, isUnlimited, ask, now: this.clock.now() })
    try {
      const found = await this.arrs.lookUp(ask)
      if (found === null) {
        throw new ArrError({
          kind: ARR_ERROR_KINDS.failed,
          message: `The ${ask.type} downloader does not know this title`,
        })
      }
      if (found.existingId !== null) throw new RequestRefusal(HELD_ALREADY)
      const arrId = await this.addTo({ type: ask.type, found })
      const commandId = await this.arrs.search({ type: ask.type, arrId })
      this.finish({ ask, title: found.title, arrId, commandId })
    } catch (error) {
      this.release(ask)
      throw error
    }
    const made = this.rowOf(ask)
    if (made === null) throw new Error('A request vanished as it was made')
    await this.settleFirst(made)
    return viewOf({ row: this.rowOf(ask) ?? made, account })
  }

  private rowOf(ask: TitleRequestAsk): KeptRequest | null {
    return this.rows().find((kept) => kept.type === ask.type && kept.tmdb_id === ask.tmdbId) ?? null
  }

  /**
   * Reads a new request's status once, so the answer already says a title
   * not out yet waits for its day; an arr that fails leaves it searching.
   */
  private async settleFirst(row: KeptRequest): Promise<void> {
    if (row.arr_id === null) return
    const arrId = row.arr_id
    await this.readStatus({ row, arrId })
      .then((status) => this.keepStatus({ row, status }))
      .catch((error: unknown) => {
        this.log.warn(`Left a new request searching: ${errorMessage(error)}`)
      })
  }

  // The arr's root folders, kept since the last read, else read now.
  private async rootFoldersOf(type: MatchItemType): Promise<string[]> {
    return this.rootFolders.get(type) ?? this.readRootFolders(type)
  }

  private async readRootFolders(type: MatchItemType): Promise<string[]> {
    const folders = await this.arrs.rootFolders(type)
    this.rootFolders.set(type, folders)
    return folders
  }

  /**
   * Every few hours: reads each arr's root folders again, then each request
   * nothing was found for, one at a time so a struggling arr is asked little
   * at once. One out by now that nothing is downloading is searched for
   * again, so a title not out when it was asked for downloads once it is.
   */
  async sweep(): Promise<void> {
    const types = [ITEM_TYPES.movie, ITEM_TYPES.show].filter((type) => this.arrs.isOn(type))
    await Promise.all(
      types.map((type) =>
        this.readRootFolders(type).catch((error: unknown) => {
          this.log.warn(`Kept the ${type} downloader's root folders: ${errorMessage(error)}`)
        }),
      ),
    )
    const due = this.rows().filter(
      (row) => row.arr_id !== null && this.arrs.isOn(row.type) && SWEPT_STATUSES.has(row.status),
    )
    await due.reduce<Promise<void>>(
      (previous, row) =>
        previous.then(() =>
          row.arr_id === null
            ? undefined
            : this.recheck({ row, arrId: row.arr_id }).catch((error: unknown) => {
                this.log.warn(`Could not check on a request: ${errorMessage(error)}`)
              }),
        ),
      Promise.resolve(),
    )
  }

  // Reads the request's status anew, and searches for it again when it is out and nothing is on its way.
  private async recheck({ row, arrId }: RecheckProps): Promise<void> {
    const key = requestKeyOf({ type: row.type, tmdbId: row.tmdb_id })
    const status = await this.readStatus({ row, arrId })
    this.keepStatus({ row, status })
    this.statusReads.mark({ key, answer: undefined })
    if (status !== SHOWN_STATUSES.notDownloadable) return
    const commandId = await this.arrs.search({ type: row.type, arrId })
    this.db
      .prepare<SearchedParams>(
        `UPDATE download_requests SET command_id = @commandId, status = @status
          WHERE type = @type AND tmdb_id = @tmdbId`,
      )
      .run({ type: row.type, tmdbId: row.tmdb_id, commandId, status: SHOWN_STATUSES.searching })
    this.statusReads.mark({ key, answer: undefined })
  }

  // Adds the title under its letter folder, through a profile that allows `REQUEST_RESOLUTION` and nothing else; answers the arr's id.
  private async addTo({ type, found }: AddToProps): Promise<number> {
    const profileId = await this.profileIdOf(type)
    const rootFolder = letterFolderOf({
      base: this.config.requests.folders[type],
      title: found.title,
    })
    const kept = await this.rootFoldersOf(type)
    // A folder added since the last read is looked for once more before the request is refused.
    const folders = kept.includes(rootFolder) ? kept : await this.readRootFolders(type)
    if (!folders.includes(rootFolder)) {
      throw new ArrError({
        kind: ARR_ERROR_KINDS.failed,
        message: `The ${type} downloader has no root folder ${rootFolder}`,
      })
    }
    return this.arrs.add({ type, title: found, rootFolder, qualityProfileId: profileId })
  }

  // The id of the configured quality profile, once it is known to allow only `REQUEST_RESOLUTION`.
  private async profileIdOf(type: MatchItemType): Promise<number> {
    const name = this.config.requests.qualityProfile
    const profile = await this.arrs.qualityProfile({ type, name })
    if (profile === null) {
      throw new ArrError({
        kind: ARR_ERROR_KINDS.failed,
        message: `The ${type} downloader has no quality profile ${name}`,
      })
    }
    const isOnlyResolution =
      profile.resolutions.length > 0 &&
      profile.resolutions.every((resolution) => resolution === REQUEST_RESOLUTION)
    if (!isOnlyResolution) {
      throw new ArrError({
        kind: ARR_ERROR_KINDS.failed,
        message: `The ${type} downloader's ${name} profile allows more than ${REQUEST_RESOLUTION}p`,
      })
    }
    return profile.id
  }

  private reserve({ account, isUnlimited, ask, now }: ReserveProps): void {
    this.db.transaction(() => {
      const taken = this.db
        .prepare<TitleKeyParams, TakenRow>(
          'SELECT tmdb_id FROM download_requests WHERE type = @type AND tmdb_id = @tmdbId',
        )
        .get({ type: ask.type, tmdbId: ask.tmdbId })
      if (taken !== undefined) {
        throw new RequestRefusal('Someone has requested this already')
      }
      const budget = this.budgetOf({ account, isUnlimited, now })
      if (budget.left === 0) {
        throw new RequestRefusal(`Every one of the ${budget.limit} requests a day is spent`)
      }
      this.db
        .prepare<InsertParams>(
          `INSERT INTO download_requests (type, tmdb_id, account_id, title, requested_at, status)
           VALUES (@type, @tmdbId, @account, '', @at, @status)`,
        )
        .run({
          type: ask.type,
          tmdbId: ask.tmdbId,
          account,
          at: new Date(now).toISOString(),
          status: SHOWN_STATUSES.searching,
        })
    })()
  }

  private finish({ ask, title, arrId, commandId }: FinishProps): void {
    this.db
      .prepare<FinishParams>(
        `UPDATE download_requests SET title = @title, arr_id = @arrId, command_id = @commandId
          WHERE type = @type AND tmdb_id = @tmdbId`,
      )
      .run({ type: ask.type, tmdbId: ask.tmdbId, title, arrId, commandId })
    this.statusReads.mark({ key: requestKeyOf(ask), answer: undefined })
  }

  private release(ask: TitleRequestAsk): void {
    this.db
      .prepare<TitleKeyParams>(
        'DELETE FROM download_requests WHERE type = @type AND tmdb_id = @tmdbId',
      )
      .run({ type: ask.type, tmdbId: ask.tmdbId })
  }
}
