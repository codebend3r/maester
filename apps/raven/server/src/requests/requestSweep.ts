import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common'
import { CLOCK, type Clock } from '@/clock'
import { errorMessage } from '@/errorMessage'
import { DownloadRequests, SWEEP_MS } from '@/requests/downloadRequests'

// What the sweep needs of the requests: only their sweep.
type Sweeper = Pick<DownloadRequests, 'sweep'>

// How long after the server starts the first sweep runs, so a deploy every few hours never skips one.
export const FIRST_SWEEP_MS = 60 * 1000

/**
 * Runs the requests' sweep a minute after the server starts and every
 * `SWEEP_MS` after that, until the server stops or drains. A sweep that
 * fails waits for the next one.
 */
@Injectable()
export class RequestSweep implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly log = new Logger(RequestSweep.name)
  private cancel: () => void = () => undefined
  private isStopping = false

  constructor(
    @Inject(DownloadRequests) private readonly requests: Sweeper,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  onApplicationBootstrap(): void {
    this.schedule(FIRST_SWEEP_MS)
  }

  // Also what a draining instance runs, so a sweep under way finishes and none follows it.
  onModuleDestroy(): void {
    this.isStopping = true
    this.cancel()
  }

  private schedule(ms: number): void {
    if (this.isStopping) return
    this.cancel = this.clock.after({
      ms,
      run: () => {
        this.requests
          .sweep()
          .catch((error: unknown) => {
            this.log.warn(`A sweep of the requests failed: ${errorMessage(error)}`)
          })
          .finally(() => this.schedule(SWEEP_MS))
      },
    })
  }
}
