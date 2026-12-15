import { Module } from '@nestjs/common'
import { AccessModule } from '@/auth/accessModule'
import { BugReportsController } from '@/reports/bugReportsController'
import { BugReportsRepository } from '@/reports/bugReportsRepository'

// The routes ReportsModule answers.
export const REPORTS_CONTROLLERS = [BugReportsController] as const

// Bug reports sent from the clients.
@Module({
  imports: [AccessModule],
  controllers: [...REPORTS_CONTROLLERS],
  providers: [BugReportsRepository],
})
export class ReportsModule {}
