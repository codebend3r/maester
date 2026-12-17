import { Module } from '@nestjs/common'
import { AccessModule } from '@/auth/accessModule'
import { CatalogModule } from '@/catalogModule'
import { FfmpegModule } from '@/ffmpeg/ffmpegModule'
import { SourcesModule } from '@/metadata/sourcesModule'
import { AlbumClaude } from '@/music/albumClaude'
import { AlbumCoverCandidates } from '@/music/albumCoverCandidates'
import { AlbumCoverOptions } from '@/music/albumCoverOptions'
import { AlbumCoverPicturesController } from '@/music/albumCoverPicturesController'
import { AlbumCovers } from '@/music/albumCovers'
import { AlbumDiagnoses } from '@/music/albumDiagnoses'
import { AlbumMatching } from '@/music/albumMatching'
import { ArtistAbout } from '@/music/artistAbout'
import { ArtistArtClient } from '@/music/artistArtClient'
import { ArtistBackgroundOptions } from '@/music/artistBackgroundOptions'
import { AudioReader } from '@/music/audioReader'
import { CoverRematch } from '@/music/coverRematch'
import { ListenBrainzClient } from '@/music/listenBrainzClient'
import { ListenerScopes } from '@/music/listenerScope'
import { LoudnessJobs } from '@/music/loudnessJobs'
import { LoudnessScan } from '@/music/loudnessScan'
import { LrclibClient } from '@/music/lrclibClient'
import { Mixes } from '@/music/mixes'
import { MixesController } from '@/music/mixesController'
import { MusicBrainzClient } from '@/music/musicBrainzClient'
import {
  AlbumsController,
  ArtistsController,
  LibraryMusicController,
  TracksController,
} from '@/music/musicController'
import { MusicFavourites } from '@/music/musicFavourites'
import { MusicIndexer } from '@/music/musicIndexer'
import { Playlists } from '@/music/playlists'
import { PlaylistsController } from '@/music/playlistsController'
import { Radio } from '@/music/radio'
import { SimilarArtists } from '@/music/similarArtists'
import { SmartMatch } from '@/music/smartMatch'
import { TrackLyrics } from '@/music/trackLyrics'
import { TranscodeCache } from '@/music/transcodeCache'
import { WikimediaClient } from '@/music/wikimediaClient'
import { NotificationsModule } from '@/notifications/notificationsModule'

// The routes MusicModule answers.
export const MUSIC_CONTROLLERS = [
  LibraryMusicController,
  AlbumsController,
  ArtistsController,
  TracksController,
  PlaylistsController,
  MixesController,
  AlbumCoverPicturesController,
] as const

// Music: indexing audio files, covers, artists, album matching, lyrics, loudness, playlists, mixes and radio.
@Module({
  imports: [AccessModule, CatalogModule, FfmpegModule, NotificationsModule, SourcesModule],
  controllers: [...MUSIC_CONTROLLERS],
  providers: [
    AudioReader,
    AlbumCovers,
    AlbumCoverCandidates,
    AlbumCoverOptions,
    CoverRematch,
    ArtistArtClient,
    ArtistAbout,
    ArtistBackgroundOptions,
    MusicIndexer,
    MusicBrainzClient,
    WikimediaClient,
    LrclibClient,
    MusicFavourites,
    Playlists,
    ListenBrainzClient,
    SimilarArtists,
    ListenerScopes,
    Mixes,
    Radio,
    TrackLyrics,
    TranscodeCache,
    LoudnessJobs,
    LoudnessScan,
    AlbumClaude,
    AlbumMatching,
    AlbumDiagnoses,
    SmartMatch,
  ],
  exports: [
    AlbumCovers,
    AlbumMatching,
    ArtistBackgroundOptions,
    CoverRematch,
    ListenerScopes,
    LoudnessScan,
    MusicFavourites,
    MusicIndexer,
    SmartMatch,
    TranscodeCache,
    WikimediaClient,
  ],
})
export class MusicModule {}
