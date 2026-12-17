import { Inject, Injectable, Logger } from '@nestjs/common'
import { NOTIFICATION_TONES, type NotificationInput } from '@raven/core'
import { messageOf } from '@shared/server'
import { ServerEvents } from '@/events/serverEvents'
import type { AccountKey } from '@/media/viewingAccountKeys'
import { PassGuard } from '@/metadata/passGuard'
import {
  AlbumCoverOptions,
  COVER_REMATCHES,
  type CoverRematchOutcome,
} from '@/music/albumCoverOptions'
import { isMusicBrainzAway } from '@/music/albumMatching'
import { COVER_REMATCH_COPY, type CoverRematchTally } from '@/music/coverRematchCopy'
import { COVER_PICKS, type CoverAlbum, MusicCoverStore } from '@/music/musicCoverStore'
import { Notices } from '@/notifications/notices'
import { ScanControl } from '@/scanner/scanControl'
import { mapWithConcurrency } from '@/work/concurrency'

// How many albums are looked at between two notes of how far the pass is.
const PROGRESS_EVERY = 25

type CoverRematchRunProps = { libraryId: number; account: AccountKey }

type OutcomeCounts = Record<CoverRematchOutcome, number>

// How many of a pass's albums came to each outcome.
const countsOf = (outcomes: readonly CoverRematchOutcome[]): OutcomeCounts => {
  const countOf = (of: CoverRematchOutcome): number =>
    outcomes.filter((outcome) => outcome === of).length
  return {
    [COVER_REMATCHES.changed]: countOf(COVER_REMATCHES.changed),
    [COVER_REMATCHES.kept]: countOf(COVER_REMATCHES.kept),
    [COVER_REMATCHES.noneClean]: countOf(COVER_REMATCHES.noneClean),
    [COVER_REMATCHES.chosen]: countOf(COVER_REMATCHES.chosen),
  }
}

// Whether a rematch looks at an album: every one whose cover no owner chose.
const isRematched = ({ pick }: CoverAlbum): boolean => pick !== COVER_PICKS.chosen

/**
 * A rematch of a music library's covers, for the account that asked: each
 * album whose cover no owner chose is given the best cover there is for it
 * (`AlbumCoverOptions.rematch`), one album at a time, as MusicBrainz takes
 * one request a second and the archive is asked under its own limit. The
 * account is told how far the pass is every few albums and of the counts
 * at the end, each a notification, and of a failure, as nothing else would
 * show it. Stopping scans stops the pass at its next album, MusicBrainz
 * going away ends it with what it did by then, and a second run finds the
 * covers it picked already worn and changes nothing.
 */
@Injectable()
export class CoverRematch {
  private readonly logger = new Logger(CoverRematch.name)

  constructor(
    @Inject(MusicCoverStore) private readonly store: Pick<MusicCoverStore, 'albumsOf'>,
    @Inject(AlbumCoverOptions) private readonly options: Pick<AlbumCoverOptions, 'rematch'>,
    @Inject(Notices) private readonly notices: Pick<Notices, 'notify'>,
    @Inject(ServerEvents) private readonly events: Pick<ServerEvents, 'libraryChanged'>,
    @Inject(ScanControl) private readonly scans: Pick<ScanControl, 'signal'>,
  ) {}

  // How many of the library's albums a rematch looks at: every one whose cover no owner chose.
  pending(libraryId: number): number {
    return this.store.albumsOf(libraryId).filter(isRematched).length
  }

  private async pass({ libraryId, account }: CoverRematchRunProps): Promise<CoverRematchTally> {
    const listed = this.store.albumsOf(libraryId)
    const albums = listed.filter(isRematched)
    const guard = new PassGuard({
      logger: this.logger,
      failed: 'Could not rematch a cover',
      stopped: 'MusicBrainz stopped the rematch of covers',
      signal: this.scans.signal,
      stops: isMusicBrainzAway,
    })
    const done: CoverRematchOutcome[] = []
    await mapWithConcurrency({
      items: albums,
      limit: 1,
      fn: async ({ id }) => {
        const outcome = await guard.run(() => this.options.rematch(id))
        if (guard.isStopped) return
        // An album that failed keeps its cover, and is counted so.
        done.push(outcome ?? COVER_REMATCHES.kept)
        if (done.length % PROGRESS_EVERY !== 0 || done.length === albums.length) return
        this.events.libraryChanged(libraryId)
        this.notices.notify({
          account,
          message: COVER_REMATCH_COPY.progress({
            looked: done.length,
            total: albums.length,
            changed: countsOf(done)[COVER_REMATCHES.changed],
          }),
          tone: NOTIFICATION_TONES.info,
        })
      },
    })
    guard.reportStop()
    const counts = countsOf(done)
    return {
      total: albums.length,
      looked: done.length,
      changed: counts[COVER_REMATCHES.changed],
      // An album whose cover was chosen while the pass ran is kept as it is.
      kept: counts[COVER_REMATCHES.kept] + counts[COVER_REMATCHES.chosen],
      noneClean: counts[COVER_REMATCHES.noneClean],
      chosen: listed.length - albums.length,
    }
  }

  async run({ libraryId, account }: CoverRematchRunProps): Promise<void> {
    const notify = (notice: NotificationInput): void => {
      this.notices.notify({ account, ...notice })
    }
    try {
      const tally = await this.pass({ libraryId, account })
      this.logger.log(
        `Rematched the covers of library ${libraryId}: ${tally.changed} changed of ${tally.looked} looked at`,
      )
      notify({ message: COVER_REMATCH_COPY.finished(tally), tone: NOTIFICATION_TONES.info })
    } catch (error) {
      this.logger.warn(`Rematch of covers of library ${libraryId} failed: ${messageOf(error)}`)
      notify({
        message: COVER_REMATCH_COPY.failed(messageOf(error)),
        tone: NOTIFICATION_TONES.failure,
      })
    } finally {
      this.events.libraryChanged(libraryId)
    }
  }
}
