import { Body, ConflictException, Controller, Get, Inject, Put, Query, Req } from '@nestjs/common'
import {
  type Hero,
  type HeroCuration,
  isString,
  type HeroCurationChange,
  ROUTES,
} from '@raven/core'
import type { FastifyRequest } from 'fastify'
import { AdminOnly } from '@/admin/adminGuard'
import { HeroRepository } from '@/hero/heroRepository'
import { HeroSelection } from '@/hero/heroSelection'
import { LockService } from '@/lock/lockService'
import { QUERY_PARAMS } from '@/queryValues'
import { ViewingAccount } from '@/media/viewingAccountParam'
import type { AccountKey } from '@/media/viewingAccountKeys'
import { routeBody } from '@/routeBody'

// The admin's lineup for home's hero: what it shows, in what order, and the titles that could join it.
@Controller('api/hero')
export class HeroController {
  constructor(
    @Inject(HeroRepository) private readonly curation: HeroRepository,
    @Inject(HeroSelection) private readonly selection: HeroSelection,
    @Inject(LockService) private readonly lock: LockService,
  ) {}

  // The lineup as the admin edits it: the curation, else the newest releases it stands in for.
  @AdminOnly()
  @Get('curation')
  read(@Req() request: FastifyRequest, @ViewingAccount() account: AccountKey): HeroCuration {
    return this.selection.curationFor({ viewer: this.lock.viewer({ request }), account })
  }

  /**
   * Puts the given picks in place of the lineup, in their order; none goes
   * back to the newest releases. A movie's pick may name the file to showcase, a show's the library. A pick the hero can not lay out (gone, with
   * no pictures, in a library left out of the hero or locked) is dropped, a
   * repeated one kept once, and more than the hero holds is refused.
   */
  @AdminOnly()
  @Put('curation')
  replace(
    @Body(
      routeBody({
        route: ROUTES.setHeroCuration,
        message: 'picks must be a list of { kind: "item" | "album", id, mediaId?, libraryId? }.',
      }),
    )
    body: HeroCurationChange,
    @Req() request: FastifyRequest,
    @ViewingAccount() account: AccountKey,
  ): HeroCuration {
    const { picks } = body
    const viewer = this.lock.viewer({ request })
    const kept = this.selection.picksToKeep({ picks, viewer, account })
    if (kept.length > this.selection.limit) {
      throw new ConflictException(
        `The hero holds at most ${this.selection.limit} titles; take one out first.`,
      )
    }
    this.curation.replace({ picks: kept })
    return this.selection.curationFor({ viewer, account })
  }

  // The movies, shows and albums `?q=` finds that the hero can lay out, for the admin to add.
  @AdminOnly()
  @Get('candidates')
  candidates(
    @Query(QUERY_PARAMS.search) q: unknown,
    @Req() request: FastifyRequest,
    @ViewingAccount() account: AccountKey,
  ): Hero {
    return this.selection.search({
      search: isString(q) ? q.trim() : '',
      viewer: this.lock.viewer({ request }),
      account,
    })
  }
}
