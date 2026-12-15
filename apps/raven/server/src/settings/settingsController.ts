import { Body, Controller, Get, Inject, Put } from '@nestjs/common'
import {
  type DisplaySettings,
  type PlaybackSettingsState,
  type Infer,
  isPlaybackSettingsChange,
  type DisplaySettingsChange,
  ROUTES,
} from '@raven/core'
import { AdminOnly } from '@/admin/adminGuard'
import { FfmpegService } from '@/ffmpeg/ffmpegService'
import { SettingsRepository } from '@/settings/settingsRepository'
import { routeBody } from '@/routeBody'

// A change to the playback settings: any of them, each one valid.
type PlaybackSettingsChange = Infer<typeof isPlaybackSettingsChange>

// Settings that hold for every viewer: how video is played, and how pages look.
@Controller('api/settings')
export class SettingsController {
  constructor(
    @Inject(SettingsRepository) private readonly settings: SettingsRepository,
    @Inject(FfmpegService) private readonly ffmpeg: FfmpegService,
  ) {}

  private async state(): Promise<PlaybackSettingsState> {
    const [encoder, tonemapAvailable] = await Promise.all([
      this.ffmpeg.videoEncoder(),
      this.ffmpeg.canTonemap(),
    ])
    return {
      settings: this.settings.playback(),
      effective: { encoder: encoder.kind, tonemapAvailable },
    }
  }

  @Get('playback')
  playback(): Promise<PlaybackSettingsState> {
    return this.state()
  }

  // Changes the fields sent; a new choice of hardware takes effect on the next transcode.
  @AdminOnly()
  @Put('playback')
  async setPlayback(
    @Body(
      routeBody({
        route: ROUTES.setPlaybackSettings,
        message: 'Each setting must be one of the values it takes.',
      }),
    )
    change: PlaybackSettingsChange,
  ): Promise<PlaybackSettingsState> {
    const before = this.settings.playback()
    const after = this.settings.setPlayback(change)
    if (after.hwAccel !== before.hwAccel) this.ffmpeg.resetEncoder()
    return this.state()
  }

  @Get('display')
  display(): DisplaySettings {
    return this.settings.display()
  }

  // Changes the fields sent.
  @AdminOnly()
  @Put('display')
  setDisplay(
    @Body(
      routeBody({
        route: ROUTES.setDisplaySettings,
        message: 'Each setting must be one of the values it takes.',
      }),
    )
    change: DisplaySettingsChange,
  ): DisplaySettings {
    return this.settings.setDisplay(change)
  }
}
