import { Readable } from 'node:stream'
import { setImmediate, setTimeout } from 'node:timers/promises'
import { Inject, Injectable, StreamableFile } from '@nestjs/common'
import type { MediaListParams } from '@raven/core'
import { CONTENT_TYPES } from '@shared/server'
import { ListingOrders } from '@/media/listingOrders'
import { MediaRepository } from '@/media/mediaRepository'
import type { AccountKey } from '@/media/viewingAccountKeys'
import { RequestCosts } from '@/rateLimits/requestCosts'

/**
 * How many entries are read at a time: few enough that a read holds everyone else up for some
 * milliseconds, however many files the library has. A show costs more to read than a file.
 */
const FILES_AT_A_TIME = 100
const SHOWS_AT_A_TIME = 40

type WholeOf = MediaListParams & {
  libraryId: number
  account: AccountKey
  // Whose time the reading is counted against.
  request: object
}

type ListingJsonProps = {
  request: object
  // Every entry's id in the listing's order, read in the same run as the first entries.
  readIds: () => readonly number[]
  // How many entries a run reads.
  atATime: number
  // The entries of a run of ids, in their order.
  read: (ids: readonly number[]) => readonly unknown[]
  // What stands before and after the entries' JSON.
  opening: string
  closing: () => string
}

/**
 * A library's whole listing, for the grouped view, which needs every entry to build its groups,
 * and for the apps from before listings were read in pages. It is answered whole however long it
 * is, as it always was, but read and sent a run at a time, so the requests that come meanwhile are
 * answered between two runs, and only one run at a time, however many are asking. Past its
 * caller's own time (`RequestCosts`) the rest comes slower.
 */
@Injectable()
export class WholeListings {
  // The last run asked for, which the next one follows.
  private lastRun: Promise<unknown> = Promise.resolve()

  constructor(
    @Inject(ListingOrders) private readonly orders: ListingOrders,
    @Inject(MediaRepository) private readonly media: MediaRepository,
    @Inject(RequestCosts) private readonly costs: RequestCosts,
  ) {}

  // A library's videos: a JSON list of `MediaItem`.
  mediaList({ account, request, ...listing }: WholeOf): StreamableFile {
    return this.stream({
      request,
      readIds: () => this.orders.mediaIds(listing),
      atATime: FILES_AT_A_TIME,
      read: (ids) => this.media.getMany({ ids, account }),
      opening: '[',
      closing: () => ']',
    })
  }

  // A TV library's shows, then the files no show was found for: a `ShowListing` as JSON.
  showList({ account, request, ...listing }: WholeOf): StreamableFile {
    const { libraryId, search } = listing
    return this.stream({
      request,
      readIds: () => this.orders.shows(listing).map(({ id }) => id),
      atATime: SHOWS_AT_A_TIME,
      read: (showIds) => this.media.showsInOrder({ libraryId, showIds, account }),
      opening: '{"shows":[',
      closing: () =>
        `],"unmatched":${JSON.stringify(this.media.listUnmatched({ libraryId, search, account }))}}`,
    })
  }

  // Runs `work` after every run asked for before it, letting each request that is waiting go first.
  private inTurn<T>(work: () => T): Promise<T> {
    const run = this.lastRun.then(async () => {
      await setImmediate()
      return work()
    })
    this.lastRun = run.catch(() => undefined)
    return run
  }

  private stream({
    request,
    readIds,
    atATime,
    read,
    opening,
    closing,
  }: ListingJsonProps): StreamableFile {
    const sent = { isAny: false }
    const entriesJson = (run: readonly number[]): string => {
      const entries = read(run)
      if (entries.length === 0) return ''
      const lead = sent.isAny ? ',' : ''
      sent.isAny = true
      return `${lead}${entries.map((entry) => JSON.stringify(entry)).join(',')}`
    }
    /**
     * The order is read with the first entries, never as the listing is asked for: a scan that ended
     * between the two would send its new names in the old order.
     */
    const openingRun = (): string => {
      const ids = readIds()
      const later = Array.from(
        { length: Math.max(0, Math.ceil(ids.length / atATime) - 1) },
        (_, at) => {
          const run = ids.slice((at + 1) * atATime, (at + 2) * atATime)
          return () => entriesJson(run)
        },
      )
      runs.push(...later, closing)
      return `${opening}${entriesJson(ids.slice(0, atATime))}`
    }
    const runs: (() => string)[] = [openingRun]
    const nextChunk = async (): Promise<string | null> => {
      const run = runs.shift()
      if (run === undefined) return null
      const waitMs = this.costs.waitMs({ request })
      if (waitMs > 0) await setTimeout(waitMs)
      const chunk = await this.inTurn(() => this.costs.measured({ request, work: run }))
      // An empty chunk would read as nothing more to come, so the next run follows at once.
      return chunk === '' ? nextChunk() : chunk
    }
    const stream = new Readable({
      read() {
        nextChunk().then(
          (chunk) => this.push(chunk),
          (error: unknown) =>
            this.destroy(error instanceof Error ? error : new Error(String(error))),
        )
      },
    })
    return new StreamableFile(stream, { type: CONTENT_TYPES.json })
  }
}
