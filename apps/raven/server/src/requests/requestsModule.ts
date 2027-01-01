import { Module } from '@nestjs/common'
import { AccessModule } from '@/auth/accessModule'
import { ArrClient } from '@/requests/arrClient'
import { DownloadRequests } from '@/requests/downloadRequests'
import { RequestSweep } from '@/requests/requestSweep'
import { RequestCartController } from '@/requests/requestCartController'
import { RequestCarts } from '@/requests/requestCarts'
import { RequestLimits } from '@/requests/requestLimits'
import { RequestsController } from '@/requests/requestsController'
import { UpcomingModule } from '@/upcoming/upcomingModule'

// The routes RequestsModule answers.
export const REQUESTS_CONTROLLERS = [RequestsController, RequestCartController] as const

// Download requests handed to Sonarr and Radarr, each account's cart of them and its budget.
@Module({
  imports: [AccessModule, UpcomingModule],
  controllers: [...REQUESTS_CONTROLLERS],
  providers: [ArrClient, DownloadRequests, RequestLimits, RequestCarts, RequestSweep],
  exports: [RequestSweep],
})
export class RequestsModule {}
