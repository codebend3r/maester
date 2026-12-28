import { type DynamicModule, Module } from '@nestjs/common'
import type { AuthConfig } from '@raven/core'
import type { JWTVerifyGetKey } from 'jose'
import { ACCESS_RECHECK_MS } from '@/auth/accessRechecks'
import { AUTH_VERIFY } from '@/auth/authSessions'
import { AUTH_STATE, resolveAuthState } from '@/auth/effectiveAuth'
import { MEMBERSHIP_TTL } from '@/auth/membershipLookups'
import { AUTH_FETCH, type AuthFetch, createTokenVerifier } from '@/auth/tokenVerifier'
import { CLOCK, type Clock } from '@/clock'
import { SERVER_CONFIG, type ServerConfig } from '@/config'
import { DatabaseService } from '@/db/database'
import { DEPLOY_SLOT } from '@/deploy/deploySlot'
import { Draining } from '@/deploy/draining'
import { ServerEvents } from '@/events/serverEvents'
import { AI_FETCH, type AiFetch } from '@/metadata/aiClient'
import {
  DEFAULT_LISTENBRAINZ_TIMEOUT_MS,
  LISTENBRAINZ_TIMEOUT_MS,
} from '@/music/listenBrainzClient'
import { OUTBOUND_FETCH, type OutboundFetch } from '@/outboundFetch'
import { REACHABILITY_FETCH, type ReachabilityFetch } from '@/remoteAccess/reachability'
import { ScanControl } from '@/scanner/scanControl'
import { WATCH_OPTIONS, type WatchOptions } from '@/scanner/libraryWatcher'
import { RequestCosts } from '@/rateLimits/requestCosts'
import { SettingsRepository } from '@/settings/settingsRepository'
import { STARTUP_HELD, StartupWork } from '@/startupWork'

type CoreModuleRegisterProps = {
  config: ServerConfig
  outboundFetch: OutboundFetch
  aiFetch: AiFetch
  authFetch: AuthFetch
  authKeys?: JWTVerifyGetKey
  reachabilityFetch: ReachabilityFetch
  watch: WatchOptions
  accessRecheckMs: number
  membershipTtlMs: number
  shouldHoldStartupWork: boolean
  clock: Clock
}

/**
 * What every feature module reads, so it is global: the app's options (its
 * config, clock, outbound fetches and timings, which a test replaces), the
 * database, the server's events, its settings, the scan gate, the work on
 * boot and the drain, and the account config the settings and options make.
 */
@Module({})
export class CoreModule {
  static register({
    config,
    outboundFetch,
    aiFetch,
    authFetch,
    authKeys,
    reachabilityFetch,
    watch,
    accessRecheckMs,
    membershipTtlMs,
    shouldHoldStartupWork,
    clock,
  }: CoreModuleRegisterProps): DynamicModule {
    return {
      module: CoreModule,
      global: true,
      providers: [
        { provide: SERVER_CONFIG, useValue: config },
        { provide: DEPLOY_SLOT, useValue: config.deploySlot },
        Draining,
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
        { provide: MEMBERSHIP_TTL, useValue: membershipTtlMs },
        { provide: ACCESS_RECHECK_MS, useValue: accessRecheckMs },
        { provide: OUTBOUND_FETCH, useValue: outboundFetch },
        { provide: AI_FETCH, useValue: aiFetch },
        { provide: REACHABILITY_FETCH, useValue: reachabilityFetch },
        { provide: WATCH_OPTIONS, useValue: watch },
        { provide: STARTUP_HELD, useValue: shouldHoldStartupWork },
        StartupWork,
        DatabaseService,
        ServerEvents,
        SettingsRepository,
        { provide: LISTENBRAINZ_TIMEOUT_MS, useValue: DEFAULT_LISTENBRAINZ_TIMEOUT_MS },
        ScanControl,
        RequestCosts,
        { provide: CLOCK, useValue: clock },
      ],
      exports: [
        SERVER_CONFIG,
        DEPLOY_SLOT,
        Draining,
        AUTH_FETCH,
        AUTH_STATE,
        AUTH_VERIFY,
        MEMBERSHIP_TTL,
        ACCESS_RECHECK_MS,
        OUTBOUND_FETCH,
        AI_FETCH,
        REACHABILITY_FETCH,
        WATCH_OPTIONS,
        StartupWork,
        DatabaseService,
        ServerEvents,
        SettingsRepository,
        LISTENBRAINZ_TIMEOUT_MS,
        ScanControl,
        RequestCosts,
        CLOCK,
      ],
    }
  }
}
