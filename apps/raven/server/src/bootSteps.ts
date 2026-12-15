import { Inject, Injectable, type OnApplicationBootstrap } from '@nestjs/common'
import { ItemRefresher } from '@/metadata/itemRefresher'
import { MetadataService } from '@/metadata/metadataService'
import { MusicRepository } from '@/music/musicRepository'
import { ScannerService } from '@/scanner/scannerService'
import { StartupWork } from '@/startupWork'

/**
 * The work on boot, in the one order it runs: the album repair first, so the
 * passes and scans after it file music under albums already made whole; then
 * the metadata passes, the stale item sweep behind them, and the quick scans.
 *
 * The repair ran before the server listened once, which on a large library
 * held every request for as long as it took. Nothing before its step needs
 * it: requests and the folder watcher read and file albums by the folder
 * rules it enforces, and a loudness job queued on boot for an album it then
 * folds away reads that album's tracks only when it runs, finds none, and
 * leaves them to the kick each metadata pass ends with.
 */
@Injectable()
export class BootSteps implements OnApplicationBootstrap {
  constructor(
    @Inject(StartupWork) private readonly startup: StartupWork,
    @Inject(MusicRepository) private readonly music: MusicRepository,
    @Inject(MetadataService) private readonly metadata: MetadataService,
    @Inject(ItemRefresher) private readonly refresher: ItemRefresher,
    @Inject(ScannerService) private readonly scanner: ScannerService,
  ) {}

  onApplicationBootstrap(): void {
    this.startup.add([
      () => this.music.repairAlbums(),
      ...this.metadata.bootSteps(),
      ...this.refresher.bootSteps(),
      ...this.scanner.bootSteps(),
    ])
  }
}
