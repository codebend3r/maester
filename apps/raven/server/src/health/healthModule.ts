import { Module } from '@nestjs/common'
import { FfmpegModule } from '@/ffmpeg/ffmpegModule'
import { HealthController } from '@/health/healthController'
import { MetadataModule } from '@/metadata/metadataModule'
import { ThumbnailsModule } from '@/thumbnails/thumbnailsModule'

// The routes HealthModule answers.
export const HEALTH_CONTROLLERS = [HealthController] as const

// The server's health, as the clients and the container check it.
@Module({
  imports: [FfmpegModule, MetadataModule, ThumbnailsModule],
  controllers: [...HEALTH_CONTROLLERS],
})
export class HealthModule {}
