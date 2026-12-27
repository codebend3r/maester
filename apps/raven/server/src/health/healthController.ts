import { HEALTH_STATUSES } from '@raven/core'
import { Controller, Get, Inject } from '@nestjs/common'
import type { ServerHealth } from '@raven/core'
import { OpenToAnyone } from '@/auth/accountGuard'
import { FfmpegService } from '@/ffmpeg/ffmpegService'
import { MetadataService } from '@/metadata/metadataService'
import { SettingsRepository } from '@/settings/settingsRepository'
import { ThumbnailService } from '@/thumbnails/thumbnailService'

/**
 * What health says of an ffmpeg that is there. Anyone may ask, so which version it is, and with it
 * which holes it may have, is never said.
 */
const FFMPEG_FOUND = 'available'

@Controller('api/health')
export class HealthController {
  constructor(
    @Inject(FfmpegService) private readonly ffmpeg: FfmpegService,
    @Inject(ThumbnailService) private readonly thumbnails: ThumbnailService,
    @Inject(MetadataService) private readonly metadata: MetadataService,
    @Inject(SettingsRepository) private readonly settings: SettingsRepository,
  ) {}

  @OpenToAnyone()
  @Get()
  async get(): Promise<ServerHealth> {
    const [ffmpeg, tonemap, encoder] = await Promise.all([
      this.ffmpeg.version(),
      this.ffmpeg.canTonemap(),
      this.ffmpeg.videoEncoder(),
    ])
    return {
      status: HEALTH_STATUSES.ok,
      ffmpeg: ffmpeg === null ? null : FFMPEG_FOUND,
      tonemap,
      encoder: encoder.kind,
      thumbnailsPending: this.thumbnails.pending(),
      metadata: this.metadata.health(),
      serverId: this.settings.serverId(),
    }
  }
}
