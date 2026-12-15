import { Module } from '@nestjs/common'
import { CatalogModule } from '@/catalogModule'
import { FfmpegModule } from '@/ffmpeg/ffmpegModule'
import { MarkerDetection } from '@/markers/markerDetection'
import { MarkerJobs } from '@/markers/markerJobs'
import { MarkersService } from '@/markers/markersService'

// Intro and credits markers: the detection that finds them and the reads that serve them.
@Module({
  imports: [CatalogModule, FfmpegModule],
  providers: [MarkersService, MarkerJobs, MarkerDetection],
  exports: [MarkerDetection, MarkersService],
})
export class MarkersModule {}
