import { Logger } from '@nestjs/common'
import { DEFAULT_ADMIN_EMAIL } from '@raven/core'
import { describe, expect, it, vi } from 'vitest'
import { ACCOUNTS_OPT_OUT, AUTH_ENV } from '@/auth/authConfig'
import { RAVEN_ENV, readServerConfig } from '@/config'
import { REQUEST_LOG_ENV } from '@/requestLog'
import { REMOTE_ACCESS_ENV } from '@/remoteAccess/remoteAccessConfig'

describe('readServerConfig', () => {
  it('keeps 20 GiB of track transcodes unless TRANSCODE_CACHE_GB says otherwise', () => {
    const gib = 1024 ** 3
    expect(readServerConfig({})).toMatchObject({ transcodeCacheBytes: 20 * gib })
    expect(readServerConfig({ [RAVEN_ENV.transcodeCacheGb]: '5' })).toMatchObject({
      transcodeCacheBytes: 5 * gib,
    })
    expect(readServerConfig({ [RAVEN_ENV.transcodeCacheGb]: 'lots' })).toMatchObject({
      transcodeCacheBytes: 20 * gib,
    })
  })

  it('keeps 20 GiB of film strip frames unless FRAMES_CACHE_GB says otherwise', () => {
    const gib = 1024 ** 3
    expect(readServerConfig({})).toMatchObject({ framesCacheBytes: 20 * gib })
    expect(readServerConfig({ [RAVEN_ENV.framesCacheGb]: '5' })).toMatchObject({
      framesCacheBytes: 5 * gib,
    })
  })

  it('keeps 300 GiB of device download copies unless DEVICE_DOWNLOAD_CACHE_GB says otherwise', () => {
    const gib = 1024 ** 3
    expect(readServerConfig({})).toMatchObject({ deviceDownloadCacheBytes: 300 * gib })
    expect(readServerConfig({ [RAVEN_ENV.deviceDownloadCacheGb]: '50' })).toMatchObject({
      deviceDownloadCacheBytes: 50 * gib,
    })
    expect(readServerConfig({ [RAVEN_ENV.deviceDownloadCacheGb]: 'lots' })).toMatchObject({
      deviceDownloadCacheBytes: 300 * gib,
    })
  })

  it('tells suspended accounts to write to RAVEN_ADMIN_EMAIL, trimmed, or the default without one', () => {
    expect(readServerConfig({}).adminEmail).toBe(DEFAULT_ADMIN_EMAIL)
    expect(readServerConfig({ [RAVEN_ENV.adminEmail]: '  ' }).adminEmail).toBe(DEFAULT_ADMIN_EMAIL)
    expect(readServerConfig({ [RAVEN_ENV.adminEmail]: ' owner@example.com ' }).adminEmail).toBe(
      'owner@example.com',
    )
  })

  it('warns and keeps the default when RAVEN_ADMIN_EMAIL is not an address', () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined)
    try {
      expect(readServerConfig({ [RAVEN_ENV.adminEmail]: 'the owner' }).adminEmail).toBe(
        DEFAULT_ADMIN_EMAIL,
      )
      expect(warn).toHaveBeenCalledTimes(1)
      expect(readServerConfig({}).adminEmail).toBe(DEFAULT_ADMIN_EMAIL)
      expect(warn).toHaveBeenCalledTimes(1)
    } finally {
      warn.mockRestore()
    }
  })

  it('measures loudness unless LOUDNESS_SCAN turns it off', () => {
    expect(readServerConfig({})).toMatchObject({ shouldScanLoudness: true })
    expect(readServerConfig({ [RAVEN_ENV.loudnessScan]: 'off' })).toMatchObject({
      shouldScanLoudness: false,
    })
  })

  it('leaves Last.fm off until both its key and its secret are set', () => {
    expect(readServerConfig({}).lastFm).toBeNull()
    expect(readServerConfig({ [RAVEN_ENV.lastFmApiKey]: 'key' }).lastFm).toBeNull()
    expect(
      readServerConfig({ [RAVEN_ENV.lastFmApiKey]: 'key', [RAVEN_ENV.lastFmApiSecret]: '  ' })
        .lastFm,
    ).toBeNull()
    expect(
      readServerConfig({ [RAVEN_ENV.lastFmApiKey]: ' key ', [RAVEN_ENV.lastFmApiSecret]: 'secret' })
        .lastFm,
    ).toEqual({ apiKey: 'key', apiSecret: 'secret' })
  })

  it('logs requests only when RAVEN_LOG_REQUESTS turns it on', () => {
    expect(readServerConfig({})).toMatchObject({ shouldLogRequests: false })
    expect(readServerConfig({ [REQUEST_LOG_ENV.logRequests]: 'true' })).toMatchObject({
      shouldLogRequests: true,
    })
  })

  it('quick-scans on boot and every 10 minutes unless told otherwise', () => {
    expect(readServerConfig({})).toMatchObject({ scanOnStart: true, quickScanIntervalMinutes: 10 })
    expect(
      readServerConfig({ SCAN_ON_START: 'false', QUICK_SCAN_INTERVAL_MINUTES: '0' }),
    ).toMatchObject({ scanOnStart: false, quickScanIntervalMinutes: 0 })
  })

  it('holds ten titles in the hero unless HERO_COUNT says otherwise, and never fewer than one', () => {
    expect(readServerConfig({})).toMatchObject({ heroCount: 10 })
    expect(readServerConfig({ HERO_COUNT: '4' })).toMatchObject({ heroCount: 4 })
    expect(readServerConfig({ HERO_COUNT: '0' })).toMatchObject({ heroCount: 1 })
    expect(readServerConfig({ HERO_COUNT: 'many' })).toMatchObject({ heroCount: 10 })
  })

  it('leaves the AI lookup off without a key, on Haiku 5.5 at low effort, 200 a day', () => {
    expect(readServerConfig({})).toMatchObject({
      anthropicApiKey: null,
      aiMatchModel: 'claude-haiku-5-5',
      aiMatchEffort: 'low',
      aiDailyLimit: 200,
    })
  })

  it('reads the key, the model, the effort and the limit', () => {
    expect(
      readServerConfig({
        ANTHROPIC_API_KEY: ' sk-ant-raven ',
        AI_MATCH_MODEL: 'claude-sonnet-5-5',
        AI_MATCH_EFFORT: 'medium',
        AI_DAILY_LIMIT: '50',
      }),
    ).toMatchObject({
      anthropicApiKey: 'sk-ant-raven',
      aiMatchModel: 'claude-sonnet-5-5',
      aiMatchEffort: 'medium',
      aiDailyLimit: 50,
    })
  })

  it('takes an empty key as none, an effort it does not know as low, and at least one lookup a day', () => {
    expect(
      readServerConfig({
        ANTHROPIC_API_KEY: '  ',
        AI_MATCH_EFFORT: 'extreme',
        AI_DAILY_LIMIT: '0',
      }),
    ).toMatchObject({ anthropicApiKey: null, aiMatchEffort: 'low', aiDailyLimit: 1 })
  })

  it('leaves MDBList off without a key, at 1,000 calls a day', () => {
    expect(readServerConfig({})).toMatchObject({ mdblistApiKey: null, mdblistDailyLimit: 1000 })
  })

  it('reads the MDBList key trimmed and its limit, an empty key as none and at least one call a day', () => {
    expect(
      readServerConfig({ MDBLIST_API_KEY: ' mdb-key ', MDBLIST_DAILY_LIMIT: '250' }),
    ).toMatchObject({ mdblistApiKey: 'mdb-key', mdblistDailyLimit: 250 })
    expect(readServerConfig({ MDBLIST_API_KEY: '  ', MDBLIST_DAILY_LIMIT: '0' })).toMatchObject({
      mdblistApiKey: null,
      mdblistDailyLimit: 1,
    })
  })

  it('has no media plane until its variables are set', () => {
    expect(readServerConfig({}).mediaPlane).toEqual({
      origins: [],
      webOrigins: [],
      secret: null,
      problems: [],
      secretProblems: [],
    })
  })

  it('opts out of accounts only for exactly the opt-out value', () => {
    expect(readServerConfig({}).isAccountsOptedOut).toBe(false)
    expect(readServerConfig({ [AUTH_ENV.accounts]: ACCOUNTS_OPT_OUT }).isAccountsOptedOut).toBe(
      true,
    )
    expect(
      ['', 'on', 'OFF', ' off', 'false', '0'].map(
        (value) => readServerConfig({ [AUTH_ENV.accounts]: value }).isAccountsOptedOut,
      ),
    ).toEqual([false, false, false, false, false, false])
  })

  it("takes Netlify's proxy secret only when it is long enough to be no guess", () => {
    const secretOf = (value?: string) =>
      readServerConfig(value === undefined ? {} : { [REMOTE_ACCESS_ENV.proxySecret]: value })
        .remoteAccess.proxySecret
    expect(secretOf()).toBeNull()
    expect(secretOf('short')).toBeNull()
    expect(secretOf(` ${'s'.repeat(32)} `)).toEqual(new TextEncoder().encode('s'.repeat(32)))
  })

  it('takes the nightly scan key only when it is long enough to be no guess', () => {
    const keyOf = (value?: string) =>
      readServerConfig(value === undefined ? {} : { [RAVEN_ENV.scanApiKey]: value }).scanApiKey
    expect(keyOf()).toBeNull()
    expect(keyOf('short')).toBeNull()
    expect(keyOf(` ${'k'.repeat(32)} `)).toBe('k'.repeat(32))
  })

  it('trusts no proxy unless RAVEN_TRUSTED_PROXIES names its addresses and ranges', () => {
    const proxiesOf = (value?: string) =>
      readServerConfig(value === undefined ? {} : { [REMOTE_ACCESS_ENV.trustedProxies]: value })
        .remoteAccess.trustedProxies
    expect(proxiesOf()).toEqual([])
    expect(proxiesOf(' , ')).toEqual([])
    expect(proxiesOf(' 172.17.0.1, 172.30.84.0/24 ,fd00::/8,::1 ')).toEqual([
      '172.17.0.1',
      '172.30.84.0/24',
      'fd00::/8',
      '::1',
    ])
  })

  it('refuses to start with a trusted proxy that is no address or range', () => {
    const malformed = [
      'loopback',
      '172.17.0.1/33',
      'fd00::/129',
      '10.0.0.0/8/8',
      '10.0.0.0/',
      '10.0.0.0/-1',
    ]
    malformed.forEach((value) => {
      expect(() => readServerConfig({ [REMOTE_ACCESS_ENV.trustedProxies]: value })).toThrow(
        REMOTE_ACCESS_ENV.trustedProxies,
      )
    })
  })
})
