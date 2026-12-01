import { existsSync, mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { Inject, Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common'
import { ReplaySubject } from 'rxjs'
import { SERVER_CONFIG, type ServerConfig } from '@/config'

/** How often an instance in a slot looks for its drain file. */
const DRAIN_POLL_MS = 2_000

/** The folder under the data folder where `update.sh` leaves a slot's drain file. */
export const DRAIN_FOLDER = 'draining'

/**
 * Whether the instance is draining. `update.sh` asks the instance a release
 * replaces to drain by writing `draining/<slot>` in the data folder, the
 * one place both instances and the host share; an instance from before
 * this never looks, and simply keeps on as it was.
 *
 * Draining, the instance goes on answering what the front proxy still sends
 * it, the requests that carry its tickets, capabilities and HLS sessions, so
 * nothing playing is cut. It ends its event streams, whose clients connect
 * again through the proxy to the new instance, and it stops starting work of
 * its own (scans, sweeps, loudness, scrobbles), which the new instance now
 * does, so the two never do it twice.
 */
@Injectable()
export class Draining implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(Draining.name)
  private readonly drains = new ReplaySubject<void>(1)
  private timer: NodeJS.Timeout | null = null
  private isDraining = false

  constructor(@Inject(SERVER_CONFIG) private readonly config: ServerConfig) {}

  /** Emits once, as the instance starts to drain, and completes; late subscribers still hear it. */
  readonly started = this.drains.asObservable()

  /** A new instance in a slot was not asked to drain, whatever an earlier one in it left behind. */
  onModuleInit(): void {
    const file = this.fileOf()
    if (file === null) return
    mkdirSync(join(this.config.dataDir, DRAIN_FOLDER), { recursive: true })
    rmSync(file, { force: true })
    this.timer = setInterval(() => {
      if (existsSync(file)) this.drain()
    }, DRAIN_POLL_MS)
    this.timer.unref()
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer)
  }

  private fileOf(): string | null {
    const slot = this.config.deploySlot
    return slot === null ? null : join(this.config.dataDir, DRAIN_FOLDER, slot)
  }

  private drain(): void {
    if (this.isDraining) return
    this.isDraining = true
    if (this.timer) clearInterval(this.timer)
    this.logger.log('Draining: a newer instance takes new work; what plays here plays on')
    this.drains.next()
    this.drains.complete()
  }
}
