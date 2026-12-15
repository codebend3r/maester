import { Module } from '@nestjs/common'
import { CatalogModule } from '@/catalogModule'
import { SourcesModule } from '@/metadata/sourcesModule'
import { LibraryTitles } from '@/upcoming/libraryTitles'
import { UpcomingController } from '@/upcoming/upcomingController'
import { UpcomingScores } from '@/upcoming/upcomingScores'
import { UpcomingSearch } from '@/upcoming/upcomingSearch'
import { UpcomingShelfPages } from '@/upcoming/upcomingShelfPages'

// The routes UpcomingModule answers.
export const UPCOMING_CONTROLLERS = [UpcomingController] as const

// What is coming out, its shelves, search and scores.
@Module({
  imports: [CatalogModule, SourcesModule],
  controllers: [...UPCOMING_CONTROLLERS],
  providers: [UpcomingShelfPages, UpcomingSearch, UpcomingScores, LibraryTitles],
})
export class UpcomingModule {}
