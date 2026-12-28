import { Module } from '@nestjs/common'
import { AccessModule } from '@/auth/accessModule'
import { EventsController } from '@/events/eventsController'
import { OpenStreams } from '@/events/openStreams'

// The routes EventsModule answers.
export const EVENTS_CONTROLLERS = [EventsController] as const

// The server-sent events every client listens to.
@Module({
  imports: [AccessModule],
  controllers: [...EVENTS_CONTROLLERS],
  providers: [OpenStreams],
})
export class EventsModule {}
