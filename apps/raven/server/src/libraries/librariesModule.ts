import { Module } from '@nestjs/common'
import { AccessModule } from '@/auth/accessModule'
import { CatalogModule } from '@/catalogModule'
import { LibrariesController } from '@/libraries/librariesController'
import { LibraryCurationController } from '@/libraries/libraryCurationController'
import { LibraryJobsController } from '@/libraries/libraryJobsController'
import { LibraryListingsController } from '@/libraries/libraryListingsController'
import { LibraryViews } from '@/libraries/libraryViews'
import { WholeListings } from '@/libraries/wholeListings'
import { RatingsRefresh } from '@/libraries/ratingsRefresh'
import { MarkersModule } from '@/markers/markersModule'
import { MediaModule } from '@/media/mediaModule'
import { MetadataModule } from '@/metadata/metadataModule'
import { MusicModule } from '@/music/musicModule'
import { PlaybackModule } from '@/playback/playbackModule'
import { ScannerModule } from '@/scanner/scannerModule'
import { LibraryStudiosController, StudiosController } from '@/studios/studiosController'

// The routes LibrariesModule answers.
export const LIBRARIES_CONTROLLERS = [
  LibrariesController,
  LibraryJobsController,
  LibraryListingsController,
  LibraryCurationController,
  LibraryStudiosController,
  StudiosController,
] as const

// Libraries: their records, listings, studios, curation and the jobs an admin starts on them.
@Module({
  imports: [
    AccessModule,
    CatalogModule,
    MarkersModule,
    MediaModule,
    MetadataModule,
    MusicModule,
    PlaybackModule,
    ScannerModule,
  ],
  controllers: [...LIBRARIES_CONTROLLERS],
  providers: [LibraryViews, RatingsRefresh, WholeListings],
  exports: [RatingsRefresh],
})
export class LibrariesModule {}
