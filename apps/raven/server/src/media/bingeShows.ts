import { Inject, Injectable } from '@nestjs/common'
import { BINGE_LIMIT, type BingeState, ITEM_TYPES } from '@raven/core'
import { DatabaseService } from '@/db/database'
import { LibrariesRepository } from '@/libraries/librariesRepository'
import { MediaRepository } from '@/media/mediaRepository'
import { BINGE_OUTCOMES, type BingeOutcome } from '@/media/bingeOutcomes'
import type { AccountKey, ByAccount } from '@/media/viewingAccountKeys'
import { MetadataRepository } from '@/metadata/metadataRepository'

type BingeShowsStateProps = { account: AccountKey }

type BingeShowsSetProps = { itemId: number; binge: boolean; account: AccountKey }

type BingeShowsDismissTipProps = { account: AccountKey }

// A show an account stored: on its list while `finished_at` is null, in its history after.
type BingeShowRow = { item_id: number; finished_at: string | null }

type BingeShowsSettleProps = BingeShowsStateProps & {
  rows: readonly BingeShowRow[]
  open: ReadonlyMap<number, number[]>
}

const isBinging = (row: BingeShowRow): boolean => row.finished_at === null

const showIdOf = (row: BingeShowRow): number => row.item_id

/**
 * The shows each account is binging, at most `BINGE_LIMIT`, most recently
 * added first, and the ones it binged to the end. A show whose every episode
 * on disk is watched leaves the list for the history, where it no longer
 * counts toward the limit; marking it again brings it back. Only a show a
 * library that is not locked holds can be added, and only such a show is
 * listed, so one whose library was locked later stays off every binge card,
 * PIN or not. Removing always goes through.
 */
@Injectable()
export class BingeShows {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(MetadataRepository) private readonly metadata: MetadataRepository,
    @Inject(LibrariesRepository) private readonly libraries: LibrariesRepository,
    @Inject(MediaRepository) private readonly media: MediaRepository,
  ) {}

  private get db() {
    return this.database.db
  }

  /**
   * Every show `account` stored, a locked library's too, as the limit counts
   * them: the ones it is binging most recently added first, and the ones it
   * finished most recently finished first.
   */
  private stored({ account }: BingeShowsStateProps): BingeShowRow[] {
    return this.db
      .prepare<ByAccount, BingeShowRow>(
        `SELECT item_id, finished_at FROM binge_shows
          WHERE account_id = @account
          ORDER BY COALESCE(finished_at, added_at) DESC, item_id DESC`,
      )
      .all({ account })
  }

  // The libraries that are not locked and hold each of `itemIds`; a show none holds is left out.
  private openLibraries(itemIds: readonly number[]): Map<number, number[]> {
    const locked = this.libraries.lockedIds()
    return [...this.metadata.librariesHoldingEach(itemIds)].reduce((open, [itemId, holding]) => {
      const libraryIds = holding.filter((libraryId) => !locked.has(libraryId))
      return libraryIds.length > 0 ? open.set(itemId, libraryIds) : open
    }, new Map<number, number[]>())
  }

  /**
   * Moves each show of `rows` that `account` has watched through, in the
   * libraries `open` holds it in, from its list to its history; true when
   * one moved. One read answers for every show: a file of a show in any open
   * library is in one of that show's own, so the libraries can be asked
   * about together.
   */
  private settle({ account, rows, open }: BingeShowsSettleProps): boolean {
    const showIds = rows.filter(isBinging).map(showIdOf)
    const libraryIds = [...new Set(showIds.flatMap((showId) => open.get(showId) ?? []))]
    const unfinished = this.media.unfinishedShows({ showIds, libraryIds, account })
    const finished = showIds.filter((showId) => !unfinished.has(showId))
    if (finished.length === 0) return false
    this.db
      .prepare(
        `UPDATE binge_shows SET finished_at = ?
          WHERE account_id = @account AND item_id IN (SELECT value FROM json_each(?))`,
      )
      .run({ account }, new Date().toISOString(), JSON.stringify(finished))
    return true
  }

  /**
   * `account`'s binge shows and its history, those a library that is not
   * locked holds, and whether it has dismissed the tip. Reading it settles
   * the list first, so a show finished since the last read is in the history.
   */
  state({ account }: BingeShowsStateProps): BingeState {
    const stored = this.stored({ account })
    const open = this.openLibraries(stored.map(showIdOf))
    const isOpen = (row: BingeShowRow): boolean => open.has(row.item_id)
    const hasSettled = this.settle({ account, rows: stored.filter(isOpen), open })
    // A show that just moved sorts by when it finished, so the rows are read again.
    const rows = (hasSettled ? this.stored({ account }) : stored).filter(isOpen)
    const hasSeenTip = !!this.db
      .prepare<ByAccount, { account_id: string }>(
        'SELECT account_id FROM binge_tips WHERE account_id = @account',
      )
      .get({ account })
    return {
      ids: rows.filter(isBinging).map(showIdOf),
      historyIds: rows.filter((row) => !isBinging(row)).map(showIdOf),
      hasSeenTip,
    }
  }

  /**
   * Adding a show already on the list keeps its place, and adding one from
   * the history brings it back. Adding one dismisses the tip too, as marking
   * a first show answers it.
   */
  set({ itemId, binge, account }: BingeShowsSetProps): BingeOutcome {
    return this.db.transaction((): BingeOutcome => {
      if (!binge) {
        this.db
          .prepare('DELETE FROM binge_shows WHERE account_id = @account AND item_id = ?')
          .run({ account }, itemId)
        return BINGE_OUTCOMES.done
      }
      if (this.metadata.get(itemId)?.type !== ITEM_TYPES.show) return BINGE_OUTCOMES.missing
      if (!this.openLibraries([itemId]).has(itemId)) return BINGE_OUTCOMES.locked
      const binging = this.stored({ account }).filter(isBinging).map(showIdOf)
      if (!binging.includes(itemId) && binging.length >= BINGE_LIMIT) return BINGE_OUTCOMES.full
      this.db
        .prepare(
          `INSERT INTO binge_shows (account_id, item_id, added_at) VALUES (@account, ?, ?)
           ON CONFLICT (account_id, item_id) DO UPDATE SET finished_at = NULL`,
        )
        .run({ account }, itemId, new Date().toISOString())
      this.dismissTip({ account })
      return BINGE_OUTCOMES.done
    })()
  }

  dismissTip({ account }: BingeShowsDismissTipProps): void {
    this.db
      .prepare('INSERT INTO binge_tips (account_id) VALUES (@account) ON CONFLICT DO NOTHING')
      .run({ account })
  }
}
