import { Module } from '@nestjs/common'
import { CatalogModule } from '@/catalogModule'
import { FfmpegModule } from '@/ffmpeg/ffmpegModule'
import { MetadataModule } from '@/metadata/metadataModule'
import { MusicModule } from '@/music/musicModule'
import { PlaybackModule } from '@/playback/playbackModule'
import { LibraryWatcher } from '@/scanner/libraryWatcher'
import { ScannerService } from '@/scanner/scannerService'
import { ThumbnailsModule } from '@/thumbnails/thumbnailsModule'

// Scanning libraries, by hand, on boot and as their folders change.
@Module({
  imports: [
    CatalogModule,
    FfmpegModule,
    MetadataModule,
    MusicModule,
    PlaybackModule,
    ThumbnailsModule,
  ],
  providers: [ScannerService, LibraryWatcher],
  exports: [LibraryWatcher, ScannerService],
})
export class ScannerModule {}
