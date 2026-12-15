import { Module } from '@nestjs/common'
import { AccessModule } from '@/auth/accessModule'
import { CatalogModule } from '@/catalogModule'
import { LastFmScrobbler } from '@/scrobbling/lastFmScrobbler'
import { LastFmSignIns } from '@/scrobbling/lastFmSignIns'
import { ListenBrainzScrobbler } from '@/scrobbling/listenBrainzScrobbler'
import { ScrobbleCipher } from '@/scrobbling/scrobbleCipher'
import { ScrobbleLinks } from '@/scrobbling/scrobbleLinks'
import { ScrobbleQueue } from '@/scrobbling/scrobbleQueue'
import { ScrobbleSender } from '@/scrobbling/scrobbleSender'
import { ScrobblingController } from '@/scrobbling/scrobblingController'

// The routes ScrobblingModule answers.
export const SCROBBLING_CONTROLLERS = [ScrobblingController] as const

// Sending listens to ListenBrainz and Last.fm for the accounts linked to them.
@Module({
  imports: [AccessModule, CatalogModule],
  controllers: [...SCROBBLING_CONTROLLERS],
  providers: [
    ScrobbleCipher,
    ScrobbleLinks,
    ScrobbleQueue,
    ListenBrainzScrobbler,
    LastFmScrobbler,
    LastFmSignIns,
    ScrobbleSender,
  ],
  exports: [ScrobbleSender],
})
export class ScrobblingModule {}
