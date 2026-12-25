import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common'
import { ITEM_TYPES, isMatchItemType } from '@raven/core'
import { utcDayOf } from '@/clock'
import { FolderReader } from '@/metadata/folderReader'
import { ItemPictures } from '@/metadata/itemPictures'
import { isLocal } from '@/metadata/localItems'
import { MatchFiles } from '@/metadata/matchFiles'
import { notFound, nullWhenGone } from '@/metadata/matchPass'
import { MetadataRepository, type StoredItem } from '@/metadata/metadataRepository'
import { METADATA_QUEUE_KEYS, MetadataService } from '@/metadata/metadataService'
import { PASS_CONCURRENCY, PassGuard } from '@/metadata/passGuard'
import { Scores } from '@/metadata/scores'
import { ScoreSweep } from '@/metadata/scoreSweep'
import { TmdbClient } from '@/metadata/tmdbClient'
import { mapWithConcurrency, queueKeyOf } from '@/work/concurrency'
import { ScanControl } from '@/scanner/scanControl'
import { ItemStudios } from '@/studios/itemStudios'

const DAY_MS = 24 * 60 * 60 * 1000

type ItemRefresherRunPassProps<Title> = {
  titles: readonly Title[]
  // Logged before a title's own failure, and once when TMDB going away stopped the pass.
  failed: string
  stopped: string
  task: (title: Title) => Promise<unknown>
}

/**
 * Fetches items from TMDB again: one at a time when asked, and every day the
 * ones that have gone stale. An item TMDB no longer has is forgotten, and
 * its files go back to be matched again. Movies stored before Raven kept
 * sagas and logos learn theirs in the same sweep, and titles stored before it
 * kept every studio learn those.
 */
@Injectable()
export class ItemRefresher implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(ItemRefresher.name)
  private timer: NodeJS.Timeout | null = null

  constructor(
    @Inject(MetadataService) private readonly service: MetadataService,
    @Inject(MetadataRepository) private readonly metadata: MetadataRepository,
    @Inject(MatchFiles) private readonly files: MatchFiles,
    @Inject(TmdbClient) private readonly tmdb: TmdbClient,
    @Inject(Scores) private readonly scores: Scores,
    @Inject(ScoreSweep) private readonly scoreSweep: ScoreSweep,
    @Inject(ItemPictures) private readonly pictures: ItemPictures,
    @Inject(ScanControl) private readonly scans: ScanControl,
    @Inject(ItemStudios) private readonly studios: ItemStudios,
  ) {}

  /**
   * The sweep runs on the metadata queue at start, a step of the work on boot
   * behind the first passes (`BootSteps`), and daily after.
   */
  bootSteps(): ReadonlyArray<() => void> {
    return this.tmdb.enabled ? [this.scheduleSweep] : []
  }

  onApplicationBootstrap(): void {
    if (!this.tmdb.enabled) return
    this.timer = setInterval(this.scheduleSweep, DAY_MS)
    this.timer.unref()
  }

  private readonly scheduleSweep = (): void =>
    this.service.schedule({
      key: queueKeyOf({ kind: METADATA_QUEUE_KEYS.sweep, parts: [] }),
      task: () => this.sweep(),
    })

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer)
  }

  /**
   * Fetches an item again now: a movie or show, a show's seasons with it, a
   * season with its episodes, and for every one the pictures beside its
   * files read again. One TMDB no longer has goes, and its files go back to
   * pending, or to unmatched when a Fix match pointed there. False when it
   * went.
   */
  async refresh(itemId: number): Promise<boolean> {
    const item = this.metadata.get(itemId)
    if (!item || this.scans.isStopped) return false
    if (isLocal(item.tmdbId)) return true
    try {
      await this.fetch(item)
    } catch (error) {
      if (!notFound(error)) throw error
      this.files.forgetItem(itemId).forEach((libraryId) => this.service.enqueue(libraryId))
      return false
    }
    await this.pictures.syncLocal({
      itemIds: this.metadata.itemsUnder(itemId),
      folders: new FolderReader(this.files),
    })
    this.pictures.warmPoster(itemId)
    return true
  }

  /**
   * A refresh an admin asked for: as `refresh`, and for a movie or show
   * every poster, backdrop and logo TMDB offers is fetched too, which the
   * daily sweep leaves to Edit images. False when the item went.
   */
  async refreshWithPictures(itemId: number): Promise<boolean> {
    const isKept = await this.refresh(itemId)
    const item = this.metadata.get(itemId)
    if (!isKept || !item || isLocal(item.tmdbId) || !isMatchItemType(item.type)) return isKept
    this.pictures.warmOptions(await this.tmdb.images({ type: item.type, tmdbId: item.tmdbId }))
    return true
  }

  private async fetch(item: StoredItem): Promise<void> {
    switch (item.type) {
      case ITEM_TYPES.movie:
      case ITEM_TYPES.show: {
        const fetched =
          item.type === ITEM_TYPES.movie
            ? await this.tmdb.movie(item.tmdbId)
            : await this.tmdb.show(item.tmdbId)
        this.metadata.save({ item: fetched })
        if (item.type === ITEM_TYPES.show) await this.refreshSeasons(item.id)
        await this.scores.fetch({
          itemId: item.id,
          type: item.type,
          tmdbId: item.tmdbId,
          imdbId: fetched.imdbId,
        })
        return
      }
      case ITEM_TYPES.season:
        await this.refreshSeason(item)
        return
      case ITEM_TYPES.episode: {
        const season = item.parentId == null ? null : this.metadata.get(item.parentId)
        if (season) await this.refreshSeason(season)
        return
      }
      default: {
        const unknown: never = item.type
        throw new Error(`Cannot refresh an item of type ${String(unknown)}`)
      }
    }
  }

  private async refreshSeasons(showId: number): Promise<void> {
    const seasons = this.metadata.childIds(showId).flatMap((id) => this.metadata.get(id) ?? [])
    await seasons.reduce<Promise<void>>(
      (previous, season) => previous.then(() => this.refreshSeason(season)),
      Promise.resolve(),
    )
  }

  // Fetches one season again; a season TMDB has dropped, or a made-up one, is left as it is.
  private async refreshSeason(season: StoredItem): Promise<void> {
    if (
      this.scans.isStopped ||
      season.parentId == null ||
      season.number == null ||
      isLocal(season.tmdbId)
    )
      return
    const show = this.metadata.get(season.parentId)
    if (!show) return
    const fetched = await nullWhenGone(
      this.tmdb.season({ showTmdbId: show.tmdbId, number: season.number }),
    )
    if (fetched) this.metadata.saveSeason({ showId: show.id, number: season.number, ...fetched })
  }

  /**
   * Refreshes movies and shows fetched more than 30 days ago, or more than 7
   * days ago when they came out in the last 90 days or the show still airs.
   * One that fails is logged and the rest go on; TMDB going away stops it.
   * The scores due are topped up on their own queue, which this only wakes.
   */
  async sweep(): Promise<void> {
    if (!this.tmdb.enabled) return
    const now = Date.now()
    const window = {
      before: new Date(now - 30 * DAY_MS).toISOString(),
      recentBefore: new Date(now - 7 * DAY_MS).toISOString(),
      releasedAfter: utcDayOf(now - 90 * DAY_MS),
    }
    const stale = [
      ...this.metadata.stale({ type: ITEM_TYPES.movie, ...window }),
      ...this.metadata.stale({ type: ITEM_TYPES.show, ...window }),
    ]
    const isStopped = await this.runPass({
      titles: stale,
      failed: 'Could not refresh',
      stopped: 'Refreshing stopped for now',
      task: ({ id }) => this.refresh(id),
    })
    if (isStopped) return
    await this.fillTitleExtras()
    await this.fillStudios()
    this.scoreSweep.kick()
    await this.pictures.clearUp()
  }

  /**
   * Asks TMDB for the saga and logo of each movie, and the logo of each
   * show, stored before Raven kept them: only its pictures and saga, one
   * call each, so no credits or scores are fetched again. One TMDB no longer
   * has is noted as in no saga and with no logo; the sweep that refreshes it
   * forgets it.
   */
  private async fillTitleExtras(): Promise<void> {
    await this.runPass({
      titles: this.metadata.extrasUnchecked(),
      failed: "Could not read a title's saga and logo",
      stopped: 'Reading sagas and logos stopped for now',
      task: async ({ id, type, tmdbId }) => {
        if (type === ITEM_TYPES.show) {
          const logo = await nullWhenGone(this.tmdb.showLogo(tmdbId))
          this.metadata.saveShowLogo({ itemId: id, logo })
          return
        }
        const extras = await nullWhenGone(this.tmdb.movieExtras(tmdbId))
        this.metadata.saveMovieExtras({ itemId: id, ...(extras ?? { saga: null, logo: null }) })
      },
    })
  }

  /**
   * Asks TMDB for every studio of each title stored before Raven kept more
   * than one, one call each. One TMDB no longer has keeps the studio it had;
   * the sweep that refreshes it forgets it.
   */
  private async fillStudios(): Promise<void> {
    await this.runPass({
      titles: this.studios.unchecked(),
      failed: "Could not read a title's studios",
      stopped: 'Reading studios stopped for now',
      task: async ({ id, type, tmdbId }) => {
        const names = await nullWhenGone(this.tmdb.studios({ type, tmdbId }))
        if (names === null) this.studios.markChecked(id)
        else this.studios.replace({ itemId: id, names })
      },
    })
  }

  /**
   * Runs `task` over `titles`, a few at once: one that fails is logged and the rest go on, while
   * TMDB going away stops them all. Whether it was stopped before its end.
   */
  private async runPass<Title>({
    titles,
    failed,
    stopped,
    task,
  }: ItemRefresherRunPassProps<Title>): Promise<boolean> {
    const guard = new PassGuard({
      logger: this.logger,
      failed,
      stopped,
      signal: this.scans.signal,
    })
    await mapWithConcurrency({
      items: titles,
      limit: PASS_CONCURRENCY,
      fn: (title) => guard.run(() => task(title)),
    })
    guard.reportStop()
    return guard.isStopped
  }
}
