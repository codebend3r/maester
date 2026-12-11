import { type DynamicModule, Module } from '@nestjs/common'
import { APP_GUARD } from '@nestjs/core'
import type { AuthConfig } from '@raven/core'
import type { JWTVerifyGetKey } from 'jose'
import { ACCESS_RECHECK_MS, AccessRechecks, DEFAULT_ACCESS_RECHECK_MS } from '@/auth/accessRechecks'
import { AccountGuard } from '@/auth/accountGuard'
import { AccountTickets } from '@/auth/accountTickets'
import { AuthBackend } from '@/auth/authBackend'
import { AuthController } from '@/auth/authController'
import { AUTH_STATE, resolveAuthState } from '@/auth/effectiveAuth'
import { AUTH_VERIFY, AuthSessions } from '@/auth/authSessions'
import { TicketAccesses } from '@/auth/ticketAccesses'
import { Management } from '@/auth/management'
import { MEMBERSHIP_TTL, MEMBERSHIP_TTL_MS, MembershipLookups } from '@/auth/membershipLookups'
import { AUTH_FETCH, createTokenVerifier, type AuthFetch } from '@/auth/tokenVerifier'
import { AdminController } from '@/admin/adminController'
import { AdminGuard } from '@/admin/adminGuard'
import { AdminService } from '@/admin/adminService'
import { SERVER_CONFIG, type ServerConfig } from '@/config'
import { DatabaseService } from '@/db/database'
import { EventsController } from '@/events/eventsController'
import { ServerEvents } from '@/events/serverEvents'
import { DEPLOY_SLOT } from '@/deploy/deploySlot'
import { Draining } from '@/deploy/draining'
import { DrainWork } from '@/deploy/drainWork'
import { FfmpegService } from '@/ffmpeg/ffmpegService'
import { BrowseController } from '@/fs/browseController'
import { HealthController } from '@/health/healthController'
import { HlsController } from '@/hls/hlsController'
import { CLOCK, type Clock, SYSTEM_CLOCK } from '@/clock'
import { HlsSessions } from '@/hls/hlsSessions'
import { KeyframesService } from '@/hls/keyframesService'
import { ItemsController } from '@/items/itemsController'
import { MatchController } from '@/items/matchController'
import { PeopleController } from '@/items/peopleController'
import { ItemPictureFiles } from '@/items/itemPictureFiles'
import { PicturesController } from '@/items/picturesController'
import { ReviewsController } from '@/items/reviewsController'
import { LibrariesController } from '@/libraries/librariesController'
import { LibraryCurationController } from '@/libraries/libraryCurationController'
import { LibraryJobsController } from '@/libraries/libraryJobsController'
import { LibraryListingsController } from '@/libraries/libraryListingsController'
import { LibraryViews } from '@/libraries/libraryViews'
import { LibrariesRepository } from '@/libraries/librariesRepository'
import { RatingsRefresh } from '@/libraries/ratingsRefresh'
import { LockController } from '@/lock/lockController'
import { LockGuard } from '@/lock/lockGuard'
import { LockService } from '@/lock/lockService'
import { HeroController } from '@/hero/heroController'
import { HeroRepository } from '@/hero/heroRepository'
import { HeroSelection } from '@/hero/heroSelection'
import { BingeController } from '@/media/bingeController'
import { BingeShows } from '@/media/bingeShows'
import { FavouritesController } from '@/media/favouritesController'
import { FilePasses } from '@/media/filePasses'
import { HomeController } from '@/media/homeController'
import { MediaArtifacts } from '@/media/mediaArtifacts'
import { MediaController } from '@/media/mediaController'
import { DeviceDownloadCache } from '@/media/deviceDownloadCache'
import { MediaIndex } from '@/media/mediaIndex'
import { MediaOriginsController } from '@/media/mediaOriginsController'
import { ListingPages } from '@/media/listingPages'
import { MediaRepository } from '@/media/mediaRepository'
import { MediaTickets } from '@/media/mediaTickets'
import { SagaBackdrops } from '@/media/sagaBackdrops'
import { DolbyVisionTitles } from '@/media/dolbyVisionTitles'
import { MovieSplits } from '@/media/movieSplits'
import { TitleFavourites } from '@/media/titleFavourites'
import { UserRatings } from '@/media/userRatings'
import { ViewingAccounts } from '@/media/viewingAccounts'
import { ViewingAdoption } from '@/media/viewingAdoption'
import { ViewingRepository } from '@/media/viewingRepository'
import { WatchedCards } from '@/media/watchedCards'
import { WatchedController } from '@/media/watchedController'
import { WatchedRepository } from '@/media/watchedRepository'
import { AI_FETCH, AiClient, type AiFetch } from '@/metadata/aiClient'
import { AiDecisions } from '@/metadata/aiDecisions'
import { AiMatcher } from '@/metadata/aiMatcher'
import { ImageCache } from '@/metadata/imageCache'
import { ItemImagesRepository } from '@/metadata/itemImagesRepository'
import { ItemOverrides } from '@/metadata/itemOverrides'
import { PictureVersions } from '@/metadata/pictureVersions'
import { ItemPictures } from '@/metadata/itemPictures'
import { ItemRefresher } from '@/metadata/itemRefresher'
import { MatchFactsCache } from '@/metadata/matchFactsCache'
import { MatchFiles } from '@/metadata/matchFiles'
import { MdblistClient } from '@/metadata/mdblistClient'
import { MetadataRepository } from '@/metadata/metadataRepository'
import { MetadataService } from '@/metadata/metadataService'
import { OmdbClient } from '@/metadata/omdbClient'
import { Scores } from '@/metadata/scores'
import { ScoresRepository } from '@/metadata/scoresRepository'
import { ScoreSweep } from '@/metadata/scoreSweep'
import { METADATA_FETCH, type MetadataFetch, TmdbClient } from '@/metadata/tmdbClient'
import { AlbumCovers } from '@/music/albumCovers'
import { ArtistArtClient } from '@/music/artistArtClient'
import { ArtistAbout } from '@/music/artistAbout'
import { ArtistBackgroundOptions } from '@/music/artistBackgroundOptions'
import { WikimediaClient } from '@/music/wikimediaClient'
import { AlbumClaude } from '@/music/albumClaude'
import { AlbumDiagnoses } from '@/music/albumDiagnoses'
import { AlbumMatching } from '@/music/albumMatching'
import { SmartMatch } from '@/music/smartMatch'
import { MusicBrainzClient } from '@/music/musicBrainzClient'
import { LrclibClient } from '@/music/lrclibClient'
import {
  DEFAULT_LISTENBRAINZ_TIMEOUT_MS,
  LISTENBRAINZ_TIMEOUT_MS,
  ListenBrainzClient,
} from '@/music/listenBrainzClient'
import { ListenerScopes } from '@/music/listenerScope'
import { Mixes } from '@/music/mixes'
import { MixesController } from '@/music/mixesController'
import { MusicFavourites } from '@/music/musicFavourites'
import { Playlists } from '@/music/playlists'
import { PlaylistsController } from '@/music/playlistsController'
import { Radio } from '@/music/radio'
import { SimilarArtists } from '@/music/similarArtists'
import { TrackLyrics } from '@/music/trackLyrics'
import { TranscodeCache } from '@/music/transcodeCache'
import { LoudnessJobs } from '@/music/loudnessJobs'
import { LoudnessScan } from '@/music/loudnessScan'
import { AudioReader } from '@/music/audioReader'
import {
  AlbumsController,
  ArtistsController,
  LibraryMusicController,
  TracksController,
} from '@/music/musicController'
import { MusicIndexer } from '@/music/musicIndexer'
import { MusicCoverStore } from '@/music/musicCoverStore'
import { MusicMatchStore } from '@/music/musicMatchStore'
import { MusicRepository } from '@/music/musicRepository'
import { Filmographies } from '@/people/filmographies'
import { ArrClient } from '@/requests/arrClient'
import { DownloadRequests } from '@/requests/downloadRequests'
import { RequestSweep } from '@/requests/requestSweep'
import { RequestsController } from '@/requests/requestsController'
import { UpcomingController } from '@/upcoming/upcomingController'
import { LibraryTitles } from '@/upcoming/libraryTitles'
import { UpcomingScores } from '@/upcoming/upcomingScores'
import { UpcomingSearch } from '@/upcoming/upcomingSearch'
import { UpcomingShelfPages } from '@/upcoming/upcomingShelfPages'
import { PeopleRepository } from '@/people/peopleRepository'
import { PlaybackController } from '@/playback/playbackController'
import { BugReportsController } from '@/reports/bugReportsController'
import { Notices } from '@/notifications/notices'
import { NotificationsController } from '@/notifications/notificationsController'
import { NotificationsRepository } from '@/notifications/notificationsRepository'
import { PlayHistoryController } from '@/history/playHistoryController'
import { PlayHistoryRepository } from '@/history/playHistoryRepository'
import { BugReportsRepository } from '@/reports/bugReportsRepository'
import { SubtitlesService } from '@/playback/subtitlesService'
import { StreamsController } from '@/streams/streamsController'
import { StreamSessions } from '@/streams/streamSessions'
import { TracksService } from '@/playback/tracksService'
import { ConversionRequests } from '@/playback/conversionRequests'
import { MarkersService } from '@/markers/markersService'
import { MarkerJobs } from '@/markers/markerJobs'
import { MarkerDetection } from '@/markers/markerDetection'
import { ScanControl } from '@/scanner/scanControl'
import { assertRoutesMarked } from '@/routeMarks'
import { isNetworkShare, watchFolder } from '@/scanner/folderWatch'
import { LibraryWatcher, WATCH_OPTIONS, type WatchOptions } from '@/scanner/libraryWatcher'
import { ScannerService } from '@/scanner/scannerService'
import { LastFmScrobbler } from '@/scrobbling/lastFmScrobbler'
import { LastFmSignIns } from '@/scrobbling/lastFmSignIns'
import { ListenBrainzScrobbler } from '@/scrobbling/listenBrainzScrobbler'
import { ScrobbleCipher } from '@/scrobbling/scrobbleCipher'
import { ScrobbleLinks } from '@/scrobbling/scrobbleLinks'
import { ScrobbleQueue } from '@/scrobbling/scrobbleQueue'
import { ScrobbleSender } from '@/scrobbling/scrobbleSender'
import { ScrobblingController } from '@/scrobbling/scrobblingController'
import {
  REACHABILITY_FETCH,
  Reachability,
  type ReachabilityFetch,
} from '@/remoteAccess/reachability'
import { RemoteAccessController } from '@/remoteAccess/remoteAccessController'
import { AccountRateGuard } from '@/rateLimits/accountRateGuard'
import { SettingsController } from '@/settings/settingsController'
import { SettingsRepository } from '@/settings/settingsRepository'
import { STARTUP_HELD, StartupWork } from '@/startupWork'
import { ThumbnailService } from '@/thumbnails/thumbnailService'
import { WatchNext } from '@/media/watchNext'

export const CONTROLLERS = [
  LibrariesController,
  LibraryJobsController,
  LibraryListingsController,
  LibraryCurationController,
  MediaController,
  MediaOriginsController,
  PlaybackController,
  HlsController,
  BingeController,
  RequestsController,
  FavouritesController,
  WatchedController,
  HomeController,
  HeroController,
  UpcomingController,
  BrowseController,
  HealthController,
  ItemsController,
  MatchController,
  PeopleController,
  PicturesController,
  ReviewsController,
  LibraryMusicController,
  AlbumsController,
  ArtistsController,
  TracksController,
  PlaylistsController,
  MixesController,
  ScrobblingController,
  SettingsController,
  RemoteAccessController,
  EventsController,
  LockController,
  AdminController,
  StreamsController,
  BugReportsController,
  NotificationsController,
  PlayHistoryController,
  AuthController,
] as const

// Folders stay still for 2 s before a refresh.
const DEFAULT_WATCH: WatchOptions = {
  watchFolder,
  isNetworkShare,
  quietMs: 2_000,
}

type AppModuleRegisterProps = {
  config: ServerConfig
  metadataFetch?: MetadataFetch
  aiFetch?: AiFetch
  watch?: Partial<WatchOptions>
  authFetch?: AuthFetch
  authKeys?: JWTVerifyGetKey
  // Stands in for the web app's reachability function in tests.
  reachabilityFetch?: ReachabilityFetch
  accessRecheckMs?: number
  membershipTtlMs?: number
  // Holds the work on boot until `main.ts` says the server listens; a test's app runs it at once.
  shouldHoldStartupWork?: boolean
  clock?: Clock
}

/**
 * Takes its config as an argument so a test can point it at a temporary data
 * dir, the fetches metadata and the AI lookup use so a test can answer for TMDB and Claude, and the
 * watcher's and the access rechecks' timing so a test need not wait.
 */
@Module({})
export class AppModule {
  static register({
    config,
    metadataFetch = ({ url, init }) => fetch(url, init),
    aiFetch = (input, init) => fetch(input, init),
    watch = {},
    authFetch = ({ url, init }) => fetch(url, init),
    authKeys,
    reachabilityFetch = ({ url, init }) => fetch(url, init),
    accessRecheckMs = DEFAULT_ACCESS_RECHECK_MS,
    membershipTtlMs = MEMBERSHIP_TTL_MS,
    shouldHoldStartupWork = false,
    clock = SYSTEM_CLOCK,
  }: AppModuleRegisterProps): DynamicModule {
    assertRoutesMarked(CONTROLLERS)
    return {
      module: AppModule,
      controllers: [...CONTROLLERS],
      providers: [
        { provide: SERVER_CONFIG, useValue: config },
        { provide: DEPLOY_SLOT, useValue: config.deploySlot },
        Draining,
        DrainWork,
        { provide: AUTH_FETCH, useValue: authFetch },
        {
          provide: AUTH_STATE,
          inject: [SERVER_CONFIG, SettingsRepository],
          useFactory: (serverConfig: ServerConfig, settings: SettingsRepository) =>
            resolveAuthState({ config: serverConfig, settings }),
        },
        {
          provide: AUTH_VERIFY,
          inject: [AUTH_STATE],
          useFactory: (auth: AuthConfig) =>
            createTokenVerifier({ config: auth, keys: authKeys, authFetch }),
        },
        AuthBackend,
        { provide: MEMBERSHIP_TTL, useValue: membershipTtlMs },
        MembershipLookups,
        AuthSessions,
        Management,
        AccountTickets,
        { provide: ACCESS_RECHECK_MS, useValue: accessRecheckMs },
        AccessRechecks,
        { provide: METADATA_FETCH, useValue: metadataFetch },
        { provide: AI_FETCH, useValue: aiFetch },
        { provide: REACHABILITY_FETCH, useValue: reachabilityFetch },
        Reachability,
        { provide: WATCH_OPTIONS, useValue: { ...DEFAULT_WATCH, ...watch } },
        { provide: STARTUP_HELD, useValue: shouldHoldStartupWork },
        StartupWork,
        DatabaseService,
        ServerEvents,
        LibrariesRepository,
        LibraryViews,
        SettingsRepository,
        PictureVersions,
        ItemImagesRepository,
        ItemPictureFiles,
        ScoresRepository,
        MetadataRepository,
        PeopleRepository,
        ItemOverrides,
        SagaBackdrops,
        MediaRepository,
        ListingPages,
        WatchNext,
        HeroRepository,
        HeroSelection,
        MovieSplits,
        DolbyVisionTitles,
        ViewingAdoption,
        ViewingAccounts,
        ViewingRepository,
        TitleFavourites,
        UserRatings,
        BingeShows,
        ArrClient,
        DownloadRequests,
        RequestSweep,
        WatchedCards,
        WatchedRepository,
        MediaIndex,
        MusicRepository,
        AudioReader,
        AlbumCovers,
        ArtistArtClient,
        ArtistAbout,
        ArtistBackgroundOptions,
        MusicIndexer,
        MusicCoverStore,
        MusicMatchStore,
        MusicBrainzClient,
        WikimediaClient,
        LrclibClient,
        MusicFavourites,
        Playlists,
        { provide: LISTENBRAINZ_TIMEOUT_MS, useValue: DEFAULT_LISTENBRAINZ_TIMEOUT_MS },
        ListenBrainzClient,
        SimilarArtists,
        ListenerScopes,
        Mixes,
        Radio,
        ScrobbleCipher,
        ScrobbleLinks,
        ScrobbleQueue,
        ListenBrainzScrobbler,
        LastFmScrobbler,
        LastFmSignIns,
        ScrobbleSender,
        TrackLyrics,
        TranscodeCache,
        DeviceDownloadCache,
        LoudnessJobs,
        LoudnessScan,
        AlbumClaude,
        AlbumMatching,
        AlbumDiagnoses,
        SmartMatch,
        MatchFiles,
        AiDecisions,
        TmdbClient,
        MatchFactsCache,
        Filmographies,
        UpcomingShelfPages,
        UpcomingSearch,
        UpcomingScores,
        LibraryTitles,
        OmdbClient,
        MdblistClient,
        AiClient,
        AiMatcher,
        ImageCache,
        Scores,
        ScoreSweep,
        ItemPictures,
        MetadataService,
        ItemRefresher,
        FfmpegService,
        ThumbnailService,
        TracksService,
        ConversionRequests,
        MarkersService,
        MarkerJobs,
        MarkerDetection,
        ScanControl,
        KeyframesService,
        { provide: CLOCK, useValue: clock },
        HlsSessions,
        FilePasses,
        TicketAccesses,
        SubtitlesService,
        MediaArtifacts,
        ScannerService,
        RatingsRefresh,
        LibraryWatcher,
        AdminService,
        LockService,
        MediaTickets,
        StreamSessions,
        BugReportsRepository,
        NotificationsRepository,
        Notices,
        PlayHistoryRepository,
        // First the account gate: with accounts ready, every route but the open ones needs an account.
        { provide: APP_GUARD, useClass: AccountGuard },
        // Then each account's own budget on the routes that check or hand out a secret.
        { provide: APP_GUARD, useClass: AccountRateGuard },
        // Every route passes the lock first; those marked PrivateBy, or on a controller that is, are held.
        { provide: APP_GUARD, useClass: LockGuard },
        // Then the admin lock, which holds back the routes marked AdminOnly.
        { provide: APP_GUARD, useClass: AdminGuard },
      ],
    }
  }
}
