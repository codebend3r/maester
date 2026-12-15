import { Module } from '@nestjs/common'
import { AccessModule } from '@/auth/accessModule'
import { CatalogModule } from '@/catalogModule'
import { PlayHistoryController } from '@/history/playHistoryController'
import { PlayHistoryRepository } from '@/history/playHistoryRepository'
import { MusicModule } from '@/music/musicModule'

// The routes HistoryModule answers.
export const HISTORY_CONTROLLERS = [PlayHistoryController] as const

// What each account played, and when.
@Module({
  imports: [AccessModule, CatalogModule, MusicModule],
  controllers: [...HISTORY_CONTROLLERS],
  providers: [PlayHistoryRepository],
})
export class HistoryModule {}
