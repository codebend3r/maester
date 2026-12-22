import {
  Controller,
  HttpCode,
  Inject,
  Post,
  Req,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common'
import { HTTP_STATUSES, bearerToken, sameSecret } from '@shared/server'
import type { FastifyRequest } from 'fastify'
import { ForViewers } from '@/admin/adminGuard'
import { OpenToAnyone } from '@/auth/accountGuard'
import { RAVEN_ENV, SERVER_CONFIG, type ServerConfig } from '@/config'
import { Public } from '@/lock/lockGuard'
import { StrictlyLimited } from '@/rateLimits/rateTiers'
import { NightlyScan } from '@/scanner/nightlyScan'

// Called by Sparrow's nightly job (`apps/sparrow/api/sparrow/nightly/raven.py`), never by a client.
export const NIGHTLY_SCAN_PATH = '/api/scans/nightly'

type NightlyScanStarted = { libraries: number }

/**
 * Starts a full scan of every library for a job no one is signed in to. The
 * key (`RAVEN_SCAN_API_KEY`) is its whole permission, and starting scans is
 * all it opens; without one set the route refuses everyone.
 */
@Controller()
export class NightlyScanController {
  constructor(
    @Inject(SERVER_CONFIG) private readonly config: Pick<ServerConfig, 'scanApiKey'>,
    @Inject(NightlyScan) private readonly nightly: NightlyScan,
  ) {}

  @OpenToAnyone()
  @ForViewers()
  @Public()
  @StrictlyLimited()
  @HttpCode(HTTP_STATUSES.ok)
  @Post(NIGHTLY_SCAN_PATH)
  start(@Req() request: FastifyRequest): NightlyScanStarted {
    const expected = this.config.scanApiKey
    const given = bearerToken({ header: request.headers.authorization })
    if (expected === null || given === null || !sameSecret({ given, expected })) {
      throw new UnauthorizedException(`This needs the server's ${RAVEN_ENV.scanApiKey}.`)
    }
    const libraries = this.nightly.start()
    if (libraries === null) throw new ServiceUnavailableException('Scans are stopped.')
    return { libraries }
  }
}
