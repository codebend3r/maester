import { Inject, Injectable, type OnApplicationBootstrap } from '@nestjs/common'
import { Draining } from '@/deploy/draining'
import { FramesService } from '@/frames/framesService'
import { ItemRefresher } from '@/metadata/itemRefresher'
import { LoudnessScan } from '@/music/loudnessScan'
import { LibraryWatcher } from '@/scanner/libraryWatcher'
import { NightlyScan } from '@/scanner/nightlyScan'
import { RequestSweep } from '@/requests/requestSweep'
import { ScrobbleSender } from '@/scrobbling/scrobbleSender'
import { StartupWork } from '@/startupWork'

/**
 * Stops the work a draining instance would start of its own, as its shutdown
 * would: the boot's steps, the watches and quick scans, the rest of a
 * nightly scan, the daily sweep, the loudness scan, the scrobbles, the
 * requests' sweep and the film strips' frames. Each stop is the one its
 * shutdown runs, so running it again then changes nothing.
 */
@Injectable()
export class DrainWork implements OnApplicationBootstrap {
  constructor(
    @Inject(Draining) private readonly draining: Draining,
    @Inject(StartupWork) private readonly startup: StartupWork,
    @Inject(LibraryWatcher) private readonly watcher: LibraryWatcher,
    @Inject(NightlyScan) private readonly nightly: NightlyScan,
    @Inject(ItemRefresher) private readonly refresher: ItemRefresher,
    @Inject(LoudnessScan) private readonly loudness: LoudnessScan,
    @Inject(ScrobbleSender) private readonly scrobbles: ScrobbleSender,
    @Inject(RequestSweep) private readonly requestSweep: RequestSweep,
    @Inject(FramesService) private readonly frames: FramesService,
  ) {}

  onApplicationBootstrap(): void {
    this.draining.started.subscribe(() => {
      this.startup.onModuleDestroy()
      this.watcher.onModuleDestroy()
      this.nightly.onModuleDestroy()
      this.refresher.onModuleDestroy()
      this.loudness.onModuleDestroy()
      this.scrobbles.onModuleDestroy()
      this.requestSweep.onModuleDestroy()
      this.frames.onModuleDestroy()
    })
  }
}
