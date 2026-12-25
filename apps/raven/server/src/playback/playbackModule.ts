import { Module } from '@nestjs/common'
import { AccessModule } from '@/auth/accessModule'
import { CatalogModule } from '@/catalogModule'
import { FfmpegModule } from '@/ffmpeg/ffmpegModule'
import { FramesController } from '@/frames/framesController'
import { FramesService } from '@/frames/framesService'
import { HlsController } from '@/hls/hlsController'
import { HlsSessions } from '@/hls/hlsSessions'
import { KeyframesService } from '@/hls/keyframesService'
import { MarkersModule } from '@/markers/markersModule'
import { FilePasses } from '@/media/filePasses'
import { MediaArtifacts } from '@/media/mediaArtifacts'
import { ConversionRequests } from '@/playback/conversionRequests'
import { PlaybackController } from '@/playback/playbackController'
import { ProbeCache } from '@/playback/probeCache'
import { SubtitlesService } from '@/playback/subtitlesService'
import { TracksService } from '@/playback/tracksService'
import { HeldStreams } from '@/streams/heldStreams'
import { StreamSessions } from '@/streams/streamSessions'
import { StreamsController } from '@/streams/streamsController'
import { ThumbnailsModule } from '@/thumbnails/thumbnailsModule'

// The routes PlaybackModule answers.
export const PLAYBACK_CONTROLLERS = [
  PlaybackController,
  FramesController,
  HlsController,
  StreamsController,
] as const

// Playing a file: its tracks and subtitles, its film strip, conversions, HLS sessions, streams and what each file's artifacts are.
@Module({
  imports: [AccessModule, CatalogModule, FfmpegModule, MarkersModule, ThumbnailsModule],
  controllers: [...PLAYBACK_CONTROLLERS],
  providers: [
    FramesService,
    TracksService,
    SubtitlesService,
    ConversionRequests,
    ProbeCache,
    KeyframesService,
    HlsSessions,
    StreamSessions,
    HeldStreams,
    FilePasses,
    MediaArtifacts,
  ],
  exports: [FilePasses, FramesService, HlsSessions, MediaArtifacts, StreamSessions],
})
export class PlaybackModule {}
