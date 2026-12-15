import { HEADERS, HTTP_STATUSES } from '@shared/server'
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpException,
  Inject,
  Post,
  Req,
  Res,
} from '@nestjs/common'
import { type LockState, type UnlockRequest, ROUTES } from '@raven/core'
import type { FastifyReply, FastifyRequest } from 'fastify'
import { ForViewers } from '@/admin/adminGuard'
import { LockService } from '@/lock/lockService'
import { StrictlyLimited } from '@/rateLimits/rateTiers'
import { routeBody } from '@/routeBody'

@Controller('api/lock')
export class LockController {
  constructor(@Inject(LockService) private readonly lock: LockService) {}

  @Get()
  state(@Req() request: FastifyRequest): LockState {
    return this.lock.state({ request })
  }

  // `{ pin }`: opens every locked library for this browser, to the owner once accounts are ready.
  @ForViewers()
  @StrictlyLimited()
  @Post('unlock')
  @HttpCode(HTTP_STATUSES.ok)
  unlock(
    @Body(routeBody({ route: ROUTES.unlock, message: 'pin must be text' })) body: UnlockRequest,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): LockState {
    const { pin } = body
    const unlocking = this.lock.unlock({ pin, request })
    if (!unlocking.ok) throw new HttpException(unlocking.message, unlocking.status)
    reply.header(HEADERS.setCookie, unlocking.cookie)
    return { available: true, unlocked: true }
  }

  /**
   * Shuts the locked libraries again for this browser, and for an account
   * ends what its tickets opened past the PIN on a locked library.
   */
  @ForViewers()
  @Post('lock')
  @HttpCode(HTTP_STATUSES.ok)
  relock(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): LockState {
    reply.header(HEADERS.setCookie, this.lock.relock({ request }))
    return { ...this.lock.state({ request }), unlocked: false }
  }
}
