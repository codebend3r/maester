import { Module } from '@nestjs/common'
import { AccessModule } from '@/auth/accessModule'
import { ArrClient } from '@/requests/arrClient'
import { DownloadRequests } from '@/requests/downloadRequests'
import { RequestSweep } from '@/requests/requestSweep'
import { RequestsController } from '@/requests/requestsController'
import { UpcomingModule } from '@/upcoming/upcomingModule'

// The routes RequestsModule answers.
export const REQUESTS_CONTROLLERS = [RequestsController] as const

// Download requests handed to Sonarr and Radarr.
@Module({
  imports: [AccessModule, UpcomingModule],
  controllers: [...REQUESTS_CONTROLLERS],
  providers: [ArrClient, DownloadRequests, RequestSweep],
  exports: [RequestSweep],
})
export class RequestsModule {}
