import { Module } from '@nestjs/common'
import { FfmpegModule } from '@/ffmpeg/ffmpegModule'
import { SettingsController } from '@/settings/settingsController'

// The routes SettingsModule answers.
export const SETTINGS_CONTROLLERS = [SettingsController] as const

// The server settings an admin changes from a client.
@Module({
  imports: [FfmpegModule],
  controllers: [...SETTINGS_CONTROLLERS],
})
export class SettingsModule {}
