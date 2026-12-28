import { randomBytes, randomUUID } from 'node:crypto'
import { Inject, Injectable } from '@nestjs/common'
import {
  DEFAULT_DISPLAY_SETTINGS,
  DEFAULT_PLAYBACK_SETTINGS,
  DEFAULT_REMOTE_ACCESS_SETTINGS,
  type DisplaySettings,
  type PlaybackSettings,
  type RemoteAccessChange,
  type RemoteAccessSettings,
  isDisplaySettings,
  isRemoteAccessSettings,
  type Guard,
  isAccountId,
  isPlaybackSettings,
  isRecord,
  isServerId,
  isString,
  object,
  type ServerId,
} from '@raven/core'
import { DatabaseService } from '@/db/database'
import { parseJsonAs } from '@/db/json'
import { NOTHING_TRIED, type Tried, isTried } from '@/lock/wrongTries'

export const SETTINGS_KEYS = {
  playback: 'playback',
  display: 'display',
  admin: 'admin',
  pictures: 'pictures',
  accounts: 'accounts',
  viewing: 'viewing',
  scrobble: 'scrobble',
  remoteAccess: 'remoteAccess',
  server: 'server',
  downloads: 'downloads',
  pinTries: 'pinTries',
} as const

// The owner who took over the viewing recorded before accounts, and when.
const isViewingRecord = object({ ownerId: isAccountId, adoptedAt: isString })

type SettingsRepositoryStoredProps = { key: string }

type SettingsRepositoryReadProps = { key: string }

type SettingsRepositoryWriteProps = { key: string; value: unknown }

type SettingsRepositoryMergedProps<T> = { key: string; defaults: T; guard: Guard<T> }

type SettingsRepositorySecretAtProps = { key: string }

type SettingsRepositoryMarkAccountsEnforcedProps = { at: Date }

type SettingsRepositoryMarkViewingOwnerProps = { ownerId: string; at: Date }

// Server-wide settings, one JSON value per key, each read with its defaults filled in.
@Injectable()
export class SettingsRepository {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  private get db() {
    return this.database.db
  }

  private stored({ key }: SettingsRepositoryStoredProps): string | null {
    const row = this.db
      .prepare<[string], { value: string }>('SELECT value FROM settings WHERE key = ?')
      .get(key)
    return row?.value ?? null
  }

  private read({ key }: SettingsRepositoryReadProps): Record<string, unknown> | null {
    const json = this.stored({ key })
    return json === null ? null : parseJsonAs({ json, guard: isRecord })
  }

  private write({ key, value }: SettingsRepositoryWriteProps): void {
    this.db
      .prepare(
        `INSERT INTO settings (key, value) VALUES (?, ?)
         ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
      )
      .run(key, JSON.stringify(value))
  }

  // The stored value over the defaults, every field present; one that no longer reads falls back to the defaults.
  private merged<T>({ key, defaults, guard }: SettingsRepositoryMergedProps<T>): T {
    const merged = { ...defaults, ...this.read({ key }) }
    return guard(merged) ? merged : defaults
  }

  // How video is played.
  playback(): PlaybackSettings {
    return this.merged({
      key: SETTINGS_KEYS.playback,
      defaults: DEFAULT_PLAYBACK_SETTINGS,
      guard: isPlaybackSettings,
    })
  }

  // Changes the fields given and keeps the rest.
  setPlayback(change: Partial<PlaybackSettings>): PlaybackSettings {
    const next: PlaybackSettings = { ...this.playback(), ...change }
    this.write({ key: SETTINGS_KEYS.playback, value: next })
    return next
  }

  // How pages look: whether a movie's title shows as its logo.
  display(): DisplaySettings {
    return this.merged({
      key: SETTINGS_KEYS.display,
      defaults: DEFAULT_DISPLAY_SETTINGS,
      guard: isDisplaySettings,
    })
  }

  // Changes the fields given and keeps the rest.
  setDisplay(change: Partial<DisplaySettings>): DisplaySettings {
    const next: DisplaySettings = { ...this.display(), ...change }
    this.write({ key: SETTINGS_KEYS.display, value: next })
    return next
  }

  // How raven is reached from outside the home network.
  remoteAccess(): RemoteAccessSettings {
    return this.merged({
      key: SETTINGS_KEYS.remoteAccess,
      defaults: DEFAULT_REMOTE_ACCESS_SETTINGS,
      guard: isRemoteAccessSettings,
    })
  }

  // Changes the fields given and keeps the rest.
  setRemoteAccess(change: RemoteAccessChange): RemoteAccessSettings {
    const next: RemoteAccessSettings = { ...this.remoteAccess(), ...change }
    this.write({ key: SETTINGS_KEYS.remoteAccess, value: next })
    return next
  }

  /**
   * The secret the admin lock signs its cookies with: made the first time it
   * is asked for and kept from then on, so a restart or a redeploy leaves
   * every browser's admin lock as it was.
   */
  adminSecret(): string {
    return this.secretAt({ key: SETTINGS_KEYS.admin })
  }

  /**
   * The secret picture versions are keyed with, kept the same way, so a
   * picture's address outlives a restart and every cache holding it stays good.
   */
  pictureSecret(): string {
    return this.secretAt({ key: SETTINGS_KEYS.pictures })
  }

  /**
   * The secret scrobble tokens are sealed and Last.fm's sign-in state is
   * signed with, kept the same way, so a link outlives a restart.
   */
  scrobbleSecret(): string {
    return this.secretAt({ key: SETTINGS_KEYS.scrobble })
  }

  /**
   * The secret download permits are signed with, kept the same way, so a
   * device's downloads carry on past a restart or a release.
   */
  downloadSecret(): string {
    return this.secretAt({ key: SETTINGS_KEYS.downloads })
  }

  /**
   * The wrong library PINs in a row, and the pause they earned, kept so that a restart does not
   * forget them and both instances of a release count one guesser once.
   */
  pinTries(): Tried {
    return this.merged({ key: SETTINGS_KEYS.pinTries, defaults: NOTHING_TRIED, guard: isTried })
  }

  setPinTries(tried: Tried): void {
    this.write({ key: SETTINGS_KEYS.pinTries, value: tried })
  }

  private secretAt({ key }: SettingsRepositorySecretAtProps): string {
    const stored = this.read({ key })?.secret ?? null
    if (isString(stored) && stored !== '') return stored
    const secret = randomBytes(32).toString('base64url')
    this.write({ key, value: { secret } })
    return secret
  }

  /**
   * This server's own id: a uuid made the first time it is asked for and kept
   * from then on, so every account's server list and pins name the server,
   * whichever origin reached it, across restarts and redeploys.
   */
  serverId(): ServerId {
    const stored = this.read({ key: SETTINGS_KEYS.server })?.id ?? null
    if (isServerId(stored)) return stored
    const id = randomUUID()
    this.write({ key: SETTINGS_KEYS.server, value: { id } })
    return id
  }

  // When this server first ran with accounts ready, or null if it never has.
  accountsEnforcedAt(): string | null {
    if (this.stored({ key: SETTINGS_KEYS.accounts }) === null) return null
    const stored = this.read({ key: SETTINGS_KEYS.accounts })?.enforcedAt ?? null
    // A row that no longer reads still means accounts were enforced: never fail open on damage.
    return isString(stored) && stored !== '' ? stored : new Date(0).toISOString()
  }

  // Remembers the first start with accounts ready; later starts keep the first date.
  markAccountsEnforced({ at }: SettingsRepositoryMarkAccountsEnforcedProps): void {
    if (this.accountsEnforcedAt() !== null) return
    this.write({ key: SETTINGS_KEYS.accounts, value: { enforcedAt: at.toISOString() } })
  }

  // Forgets the record, once the operator has opted out of accounts.
  forgetAccountsEnforced(): void {
    this.db.prepare('DELETE FROM settings WHERE key = ?').run(SETTINGS_KEYS.accounts)
  }

  // The owner who adopted the viewing from before accounts, or null if none has.
  viewingOwner(): string | null {
    const stored = this.read({ key: SETTINGS_KEYS.viewing })
    return isViewingRecord(stored) ? stored.ownerId : null
  }

  // Records the owner who adopted the viewing from before accounts.
  markViewingOwner({ ownerId, at }: SettingsRepositoryMarkViewingOwnerProps): void {
    this.write({ key: SETTINGS_KEYS.viewing, value: { ownerId, adoptedAt: at.toISOString() } })
  }
}
