import { Module } from '@nestjs/common'
import { FfmpegModule } from '@/ffmpeg/ffmpegModule'
import { AiClient } from '@/metadata/aiClient'
import { AiMatcher } from '@/metadata/aiMatcher'
import { ImageCache } from '@/metadata/imageCache'
import { MatchFactsCache } from '@/metadata/matchFactsCache'
import { MdblistClient } from '@/metadata/mdblistClient'
import { OmdbClient } from '@/metadata/omdbClient'
import { TmdbClient } from '@/metadata/tmdbClient'

// The services metadata comes from: TMDB, OMDb, MDBList and Claude, and the pictures fetched from them.
@Module({
  imports: [FfmpegModule],
  providers: [
    TmdbClient,
    OmdbClient,
    MdblistClient,
    AiClient,
    AiMatcher,
    ImageCache,
    MatchFactsCache,
  ],
  exports: [
    AiClient,
    AiMatcher,
    ImageCache,
    MatchFactsCache,
    MdblistClient,
    OmdbClient,
    TmdbClient,
  ],
})
export class SourcesModule {}
