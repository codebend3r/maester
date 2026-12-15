import { Module } from '@nestjs/common'
import { AccessModule } from '@/auth/accessModule'
import { Notices } from '@/notifications/notices'
import { NotificationsController } from '@/notifications/notificationsController'
import { NotificationsRepository } from '@/notifications/notificationsRepository'

// The routes NotificationsModule answers.
export const NOTIFICATIONS_CONTROLLERS = [NotificationsController] as const

// The notices the server leaves for the owner.
@Module({
  imports: [AccessModule],
  controllers: [...NOTIFICATIONS_CONTROLLERS],
  providers: [NotificationsRepository, Notices],
  exports: [Notices],
})
export class NotificationsModule {}
