import {
  type CallHandler,
  type ExecutionContext,
  Inject,
  Injectable,
  type NestInterceptor,
} from '@nestjs/common'
import type { FastifyRequest } from 'fastify'
import { type Observable, defer, finalize } from 'rxjs'
import { RequestCosts } from '@/rateLimits/requestCosts'

/**
 * Counts the time a handler kept the thread. A listing's handler reads SQLite and answers without
 * waiting for anything, so it ends within the turn of the event loop it began in, and its time is
 * the thread's. One that waits, for the disk, TMDB or ffmpeg, ends in a later turn and is not
 * counted: that time was everyone's to use.
 */
@Injectable()
export class RequestCostMeter implements NestInterceptor {
  /**
   * When the last handler counted ended: handlers begun in one turn run one after another in it,
   * and none pays for the one before.
   */
  private countedUntil = 0

  constructor(@Inject(RequestCosts) private readonly costs: RequestCosts) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<FastifyRequest>()
    if (!this.costs.isCounted({ request })) return next.handle()
    return defer(() => {
      const startedAt = performance.now()
      const turn = { isOver: false }
      const ending = setImmediate(() => {
        turn.isOver = true
      })
      return next.handle().pipe(
        finalize(() => {
          clearImmediate(ending)
          if (turn.isOver) return
          const endedAt = performance.now()
          this.costs.charge({ request, ms: endedAt - Math.max(startedAt, this.countedUntil) })
          this.countedUntil = endedAt
        }),
      )
    })
  }
}
