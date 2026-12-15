import { Module } from '@nestjs/common'
import { CatalogModule } from '@/catalogModule'
import { FfmpegModule } from '@/ffmpeg/ffmpegModule'
import { ThumbnailService } from '@/thumbnails/thumbnailService'

// The thumbnails made from each video's frames.
@Module({
  imports: [CatalogModule, FfmpegModule],
  providers: [ThumbnailService],
  exports: [ThumbnailService],
})
export class ThumbnailsModule {}
