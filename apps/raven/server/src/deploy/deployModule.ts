import { Module } from '@nestjs/common'
import { DrainWork } from '@/deploy/drainWork'
import { MetadataModule } from '@/metadata/metadataModule'
import { MusicModule } from '@/music/musicModule'
import { PlaybackModule } from '@/playback/playbackModule'
import { RequestsModule } from '@/requests/requestsModule'
import { ScannerModule } from '@/scanner/scannerModule'
import { ScrobblingModule } from '@/scrobbling/scrobblingModule'

// Draining: the work this instance started of its own stops as a release takes its slot.
@Module({
  imports: [
    MetadataModule,
    MusicModule,
    PlaybackModule,
    RequestsModule,
    ScannerModule,
    ScrobblingModule,
  ],
  providers: [DrainWork],
})
export class DeployModule {}
