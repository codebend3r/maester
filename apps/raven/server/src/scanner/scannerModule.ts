import { Module } from '@nestjs/common'
import { CatalogModule } from '@/catalogModule'
import { FfmpegModule } from '@/ffmpeg/ffmpegModule'
import { MetadataModule } from '@/metadata/metadataModule'
import { MusicModule } from '@/music/musicModule'
import { PlaybackModule } from '@/playback/playbackModule'
import { LibraryWatcher } from '@/scanner/libraryWatcher'
import { NightlyScan } from '@/scanner/nightlyScan'
import { NightlyScanController } from '@/scanner/nightlyScanController'
import { ScannerService } from '@/scanner/scannerService'
import { ThumbnailsModule } from '@/thumbnails/thumbnailsModule'

// The routes ScannerModule answers.
export const SCANNER_CONTROLLERS = [NightlyScanController] as const

// Scanning libraries, by hand, on boot, each night and as their folders change.
@Module({
  imports: [
    CatalogModule,
    FfmpegModule,
    MetadataModule,
    MusicModule,
    PlaybackModule,
    ThumbnailsModule,
  ],
  controllers: [...SCANNER_CONTROLLERS],
  providers: [ScannerService, LibraryWatcher, NightlyScan],
  exports: [LibraryWatcher, NightlyScan, ScannerService],
})
export class ScannerModule {}
