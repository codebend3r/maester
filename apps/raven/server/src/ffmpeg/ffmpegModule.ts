import { Module } from '@nestjs/common'
import { FfmpegService } from '@/ffmpeg/ffmpegService'

// ffmpeg and ffprobe, which every feature that reads or converts a file runs through.
@Module({
  providers: [FfmpegService],
  exports: [FfmpegService],
})
export class FfmpegModule {}
