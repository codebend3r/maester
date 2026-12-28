import { Controller, Inject, type MessageEvent, Req, Res, Sse } from '@nestjs/common'
import type { FastifyReply, FastifyRequest } from 'fastify'
import { type Observable, filter, map, takeUntil } from 'rxjs'
import { AccessRechecks } from '@/auth/accessRechecks'
import { Draining } from '@/deploy/draining'
import { OpenStreams } from '@/events/openStreams'
import { ServerEvents, isForAccount } from '@/events/serverEvents'
import { RAVEN_HEADERS } from '@/http'
import { Unmetered } from '@/rateLimits/rateTiers'
import { ViewingAccounts } from '@/media/viewingAccounts'

// What tells nginx (DSM's reverse proxy) to pass each event on at once instead of buffering it.
const UNBUFFERED = 'no'

@Controller('api/events')
export class EventsController {
  constructor(
    @Inject(ServerEvents) private readonly events: ServerEvents,
    @Inject(AccessRechecks) private readonly rechecks: AccessRechecks,
    @Inject(ViewingAccounts) private readonly accounts: ViewingAccounts,
    @Inject(Draining) private readonly draining: Draining,
    @Inject(OpenStreams) private readonly streams: OpenStreams,
  ) {}

  /**
   * Server-sent events, each a `ServerEvent` as JSON: every library event, and the viewing, binge
   * and notification events of the caller's own account alone. Completes, so the response ends
   * cleanly, once the caller's account loses access; the client's reconnect then meets the account
   * gate. It completes too as the instance drains, so the client reconnects through the front proxy
   * to the instance a release started, and when the account opens more streams than it may hold.
   */
  @Unmetered()
  @Sse()
  stream(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Observable<MessageEvent> {
    // Set on the raw response, since Nest writes an event stream's head itself and skips `@Header`.
    reply.raw.setHeader(RAVEN_HEADERS.accelBuffering, UNBUFFERED)
    const account = this.accounts.keyOf({ request })
    return this.streams.held({
      account,
      stream: this.events.stream().pipe(
        takeUntil(this.rechecks.ended({ request })),
        takeUntil(this.draining.started),
        filter((envelope) => isForAccount({ envelope, account })),
        map(({ event }) => ({ data: event })),
      ),
    })
  }
}
