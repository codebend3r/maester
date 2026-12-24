import { HTTP_STATUSES } from '@shared/server'
import { Body, Controller, HttpCode, Inject, Post, Req } from '@nestjs/common'
import {
  DOWNLOAD_PERMITS_PATH,
  type DownloadPermits as DownloadPermitsAnswer,
  type DownloadPermitsRequest,
  MOST_DOWNLOAD_PERMITS,
  ROUTES,
} from '@raven/core'
import type { FastifyRequest } from 'fastify'
import { ForViewers } from '@/admin/adminGuard'
import { DownloadPermits } from '@/lock/downloadPermits'
import { StrictlyLimited } from '@/rateLimits/rateTiers'
import { routeBody } from '@/routeBody'

const EXPECTED_IDS = `mediaIds must be at most ${MOST_DOWNLOAD_PERMITS} media ids`

@Controller(DOWNLOAD_PERMITS_PATH)
export class DownloadPermitsController {
  constructor(@Inject(DownloadPermits) private readonly permits: DownloadPermits) {}

  // The permits a device keeps with its queued downloads, so they finish after the PIN locks again.
  @ForViewers()
  @StrictlyLimited()
  @HttpCode(HTTP_STATUSES.ok)
  @Post()
  issue(
    @Req() request: FastifyRequest,
    @Body(routeBody({ route: ROUTES.issueDownloadPermits, message: EXPECTED_IDS }))
    { mediaIds }: DownloadPermitsRequest,
  ): DownloadPermitsAnswer {
    return { permits: this.permits.issue({ request, mediaIds }) }
  }
}
