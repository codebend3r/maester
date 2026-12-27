import { type DynamicModule, Inject, Module, type OnModuleDestroy } from '@nestjs/common'
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core'
import type { JWTVerifyGetKey } from 'jose'
import { ADMIN_CONTROLLERS, AdminModule } from '@/admin/adminModule'
import { AdminGuard } from '@/admin/adminGuard'
import { DEFAULT_ACCESS_RECHECK_MS } from '@/auth/accessRechecks'
import { ACCESS_CONTROLLERS, AccessModule } from '@/auth/accessModule'
import { AccountGuard } from '@/auth/accountGuard'
import { MEMBERSHIP_TTL_MS } from '@/auth/membershipLookups'
import type { AuthFetch } from '@/auth/tokenVerifier'
import { BootSteps } from '@/bootSteps'
import { CatalogModule } from '@/catalogModule'
import { type Clock, SYSTEM_CLOCK } from '@/clock'
import type { ServerConfig } from '@/config'
import { CoreModule } from '@/coreModule'
import { DeployModule } from '@/deploy/deployModule'
import { EVENTS_CONTROLLERS, EventsModule } from '@/events/eventsModule'
import { FfmpegModule } from '@/ffmpeg/ffmpegModule'
import { FfmpegService } from '@/ffmpeg/ffmpegService'
import { BROWSE_CONTROLLERS, BrowseModule } from '@/fs/browseModule'
import { HEALTH_CONTROLLERS, HealthModule } from '@/health/healthModule'
import { HERO_CONTROLLERS, HeroModule } from '@/hero/heroModule'
import { HISTORY_CONTROLLERS, HistoryModule } from '@/history/historyModule'
import { ITEMS_CONTROLLERS, ItemsModule } from '@/items/itemsModule'
import { LIBRARIES_CONTROLLERS, LibrariesModule } from '@/libraries/librariesModule'
import { LockGuard } from '@/lock/lockGuard'
import { MarkersModule } from '@/markers/markersModule'
import { MEDIA_CONTROLLERS, MediaModule } from '@/media/mediaModule'
import type { AiFetch } from '@/metadata/aiClient'
import { MetadataModule } from '@/metadata/metadataModule'
import { SourcesModule } from '@/metadata/sourcesModule'
import { MUSIC_CONTROLLERS, MusicModule } from '@/music/musicModule'
import { NOTIFICATIONS_CONTROLLERS, NotificationsModule } from '@/notifications/notificationsModule'
import type { OutboundFetch } from '@/outboundFetch'
import { PLAYBACK_CONTROLLERS, PlaybackModule } from '@/playback/playbackModule'
import { AccountRateGuard } from '@/rateLimits/accountRateGuard'
import { RequestCostGuard } from '@/rateLimits/requestCostGuard'
import { RequestCostMeter } from '@/rateLimits/requestCostMeter'
import type { ReachabilityFetch } from '@/remoteAccess/reachability'
import { REMOTE_ACCESS_CONTROLLERS, RemoteAccessModule } from '@/remoteAccess/remoteAccessModule'
import { REPORTS_CONTROLLERS, ReportsModule } from '@/reports/reportsModule'
import { REQUESTS_CONTROLLERS, RequestsModule } from '@/requests/requestsModule'
import { assertRoutesMarked } from '@/routeMarks'
import { isNetworkShare, watchFolder } from '@/scanner/folderWatch'
import type { WatchOptions } from '@/scanner/libraryWatcher'
import { ScanControl } from '@/scanner/scanControl'
import { SCANNER_CONTROLLERS, ScannerModule } from '@/scanner/scannerModule'
import { SCROBBLING_CONTROLLERS, ScrobblingModule } from '@/scrobbling/scrobblingModule'
import { SETTINGS_CONTROLLERS, SettingsModule } from '@/settings/settingsModule'
import { ThumbnailsModule } from '@/thumbnails/thumbnailsModule'
import { UPCOMING_CONTROLLERS, UpcomingModule } from '@/upcoming/upcomingModule'

// Every route the server answers, each feature module's in turn.
export const CONTROLLERS = [
  ...LIBRARIES_CONTROLLERS,
  ...MEDIA_CONTROLLERS,
  ...PLAYBACK_CONTROLLERS,
  ...REQUESTS_CONTROLLERS,
  ...HERO_CONTROLLERS,
  ...UPCOMING_CONTROLLERS,
  ...BROWSE_CONTROLLERS,
  ...HEALTH_CONTROLLERS,
  ...ITEMS_CONTROLLERS,
  ...MUSIC_CONTROLLERS,
  ...SCROBBLING_CONTROLLERS,
  ...SETTINGS_CONTROLLERS,
  ...REMOTE_ACCESS_CONTROLLERS,
  ...EVENTS_CONTROLLERS,
  ...ACCESS_CONTROLLERS,
  ...ADMIN_CONTROLLERS,
  ...REPORTS_CONTROLLERS,
  ...NOTIFICATIONS_CONTROLLERS,
  ...HISTORY_CONTROLLERS,
  ...SCANNER_CONTROLLERS,
] as const

// Folders stay still for 2 s before a refresh.
const DEFAULT_WATCH: WatchOptions = {
  watchFolder,
  isNetworkShare,
  quietMs: 2_000,
}

/**
 * The feature modules, each importing the ones whose providers it injects:
 * every import points down this list, so none closes a cycle.
 */
const FEATURE_MODULES = [
  FfmpegModule,
  SettingsModule,
  SourcesModule,
  CatalogModule,
  AccessModule,
  ThumbnailsModule,
  MarkersModule,
  PlaybackModule,
  NotificationsModule,
  MusicModule,
  ScrobblingModule,
  MetadataModule,
  ScannerModule,
  UpcomingModule,
  RequestsModule,
  HeroModule,
  MediaModule,
  LibrariesModule,
  AdminModule,
  ItemsModule,
  HistoryModule,
  ReportsModule,
  RemoteAccessModule,
  EventsModule,
  HealthModule,
  BrowseModule,
  DeployModule,
] as const

type AppModuleRegisterProps = {
  config: ServerConfig
  outboundFetch?: OutboundFetch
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
 * dir, the fetches outbound calls and the AI lookup use so a test can answer
 * for TMDB and Claude, and the watcher's and the access rechecks' timing so a
 * test need not wait. The root holds only the work on boot and the guards
 * every route passes; the routes and their providers are the feature modules'.
 */
@Module({})
export class AppModule implements OnModuleDestroy {
  constructor(
    @Inject(FfmpegService) private readonly ffmpeg: FfmpegService,
    @Inject(ScanControl) private readonly scans: ScanControl,
  ) {}

  /**
   * Nest destroys the root first and the modules others import last, each
   * waiting for the one before. The caches wait for their ffmpeg as they are
   * destroyed, so it is stopped here, before any of them, or a shutdown would
   * wait out the encode and be killed with ffmpeg still running. The
   * background work that asks for it stops too, so a killed run is not
   * followed by the next.
   */
  onModuleDestroy(): void {
    this.ffmpeg.stop()
    this.scans.setStopped(true)
  }

  static register({
    config,
    outboundFetch = ({ url, init }) => fetch(url, init),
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
      imports: [
        CoreModule.register({
          config,
          outboundFetch,
          aiFetch,
          authFetch,
          authKeys,
          reachabilityFetch,
          watch: { ...DEFAULT_WATCH, ...watch },
          accessRecheckMs,
          membershipTtlMs,
          shouldHoldStartupWork,
          clock,
        }),
        ...FEATURE_MODULES,
      ],
      providers: [
        BootSteps,
        // First the account gate: with accounts ready, every route but the open ones needs an account.
        { provide: APP_GUARD, useClass: AccountGuard },
        // Then each account's own budget on the routes that check or hand out a secret.
        { provide: APP_GUARD, useClass: AccountRateGuard },
        // Then each account's share of the server's time, before the first read is made for it.
        { provide: APP_GUARD, useClass: RequestCostGuard },
        { provide: APP_INTERCEPTOR, useClass: RequestCostMeter },
        // Every route passes the lock first; those marked PrivateBy, or on a controller that is, are held.
        { provide: APP_GUARD, useClass: LockGuard },
        // Then the admin lock, which holds back the routes marked AdminOnly.
        { provide: APP_GUARD, useClass: AdminGuard },
      ],
    }
  }
}
