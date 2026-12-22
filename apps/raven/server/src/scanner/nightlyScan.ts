import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common'
import { messageOf } from '@shared/server'
import { LibrariesRepository } from '@/libraries/librariesRepository'
import { ScanControl } from '@/scanner/scanControl'
import { ScannerService } from '@/scanner/scannerService'

/**
 * A full scan of every library, asked for each night by the arrs' nightly
 * job. The libraries go one after another, so the NASes read one library's
 * files at a time. A night asked for while one is under way joins it, and
 * the libraries left are skipped once scans are stopped or the server
 * drains or shuts down.
 */
@Injectable()
export class NightlyScan implements OnModuleDestroy {
  private readonly logger = new Logger(NightlyScan.name)
  private night: Promise<void> | null = null
  private isClosed = false

  constructor(
    @Inject(LibrariesRepository) private readonly libraries: Pick<LibrariesRepository, 'list'>,
    @Inject(ScannerService) private readonly scanner: Pick<ScannerService, 'scan' | 'whenIdle'>,
    @Inject(ScanControl) private readonly scans: Pick<ScanControl, 'isStopped'>,
  ) {}

  // Starts the night, and answers how many libraries it covers; null while scans are stopped.
  start(): number | null {
    if (this.isOver()) return null
    const ids = this.libraries.list().map(({ id }) => id)
    this.night ??= this.scanEach(ids).finally(() => {
      this.night = null
    })
    return ids.length
  }

  // Resolves once no night is under way.
  async whenDone(): Promise<void> {
    await this.night
  }

  onModuleDestroy(): void {
    this.isClosed = true
  }

  private isOver(): boolean {
    return this.isClosed || this.scans.isStopped
  }

  private scanEach(ids: readonly number[]): Promise<void> {
    return ids.reduce((before, id) => before.then(() => this.scanOne(id)), Promise.resolve())
  }

  // One library that fails never keeps the rest from their scan.
  private async scanOne(id: number): Promise<void> {
    if (this.isOver()) return
    try {
      this.scanner.scan(id)
      await this.scanner.whenIdle(id)
    } catch (error) {
      this.logger.warn(`Nightly scan of library ${id} failed: ${messageOf(error)}`)
    }
  }
}
