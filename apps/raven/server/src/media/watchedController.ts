import { Body, Controller, Req, HttpCode, Inject, Put } from '@nestjs/common'
import { MAX_WATCH_TARGETS, type WatchedChange, ROUTES } from '@raven/core'
import type { FastifyRequest } from 'fastify'
import { ForViewers } from '@/admin/adminGuard'
import { LockService } from '@/lock/lockService'
import { ServerEvents } from '@/events/serverEvents'
import { WatchedCards } from '@/media/watchedCards'
import { WatchedRepository } from '@/media/watchedRepository'
import { ViewingAccount } from '@/media/viewingAccountParam'
import type { AccountKey } from '@/media/viewingAccountKeys'
import { routeBody } from '@/routeBody'
import { HTTP_STATUSES } from '@shared/server'

/**
 * Marking cuts across libraries, so it hangs off its own root, like
 * favourites. It takes no `:id`, so the lock has nothing to hold it by:
 * targets in libraries this caller may not see are skipped, and the answer
 * is the same either way.
 */
@Controller('api/watched')
export class WatchedController {
  constructor(
    @Inject(LockService) private readonly lock: LockService,
    @Inject(WatchedCards) private readonly cards: WatchedCards,
    @Inject(WatchedRepository) private readonly watched: WatchedRepository,
    @Inject(ServerEvents) private readonly events: ServerEvents,
  ) {}

  // Marks every target watched or unwatched; see `WatchedRepository.set` for what that does.
  @ForViewers()
  @Put()
  @HttpCode(HTTP_STATUSES.noContent)
  set(
    @Body(
      routeBody({
        route: ROUTES.setWatched,
        message: `Send { watched, targets }: 1 to ${MAX_WATCH_TARGETS} targets, each a file or an item.`,
      }),
    )
    change: WatchedChange,
    @Req() request: FastifyRequest,
    @ViewingAccount() account: AccountKey,
  ): void {
    this.watched.set({
      cards: this.cards.resolve({
        targets: change.targets,
        viewer: this.lock.viewer({ request }),
      }),
      watched: change.watched,
      at: new Date(),
      account,
    })
    this.events.viewingChanged(account)
  }
}
