import { createHmac, randomBytes } from 'node:crypto'
import { Inject, Injectable } from '@nestjs/common'
import {
  AUTH_HEADERS,
  AUTH_REFUSALS,
  type LockState,
  SERVER_COOKIES,
  UNLOCK_COOKIE_PATH,
} from '@raven/core'
import { SAME_SITE, readCookie, sameSecret, serializeCookie } from '@shared/server'
import type { FastifyRequest } from 'fastify'
import { type Observable, Subject } from 'rxjs'
import { authFailure } from '@/auth/authFailure'
import { AuthSessions, CALLERS, accountOf } from '@/auth/authSessions'
import { Management } from '@/auth/management'
import { SERVER_CONFIG, type ServerConfig } from '@/config'
import { LibrariesRepository } from '@/libraries/librariesRepository'
import { WrongTries } from '@/lock/wrongTries'
import { MediaIndex } from '@/media/mediaIndex'
import { MetadataRepository } from '@/metadata/metadataRepository'
import { MusicRepository } from '@/music/musicRepository'
import { SettingsRepository } from '@/settings/settingsRepository'

// What a route's `:id` names, so its library can be found: a library, a video, a movie or show, or an album.
export const PRIVACIES = {
  library: 'library',
  media: 'media',
  item: 'item',
  album: 'album',
} as const

export type Privacy = (typeof PRIVACIES)[keyof typeof PRIVACIES]

type SeesProps = { privacy: Privacy; id: number }

// What one request may see of the locked libraries.
export type Viewer = {
  // A library shows at all, by its name and type, unless it is locked and the caller cannot manage.
  listsLibrary: (libraryId: number) => boolean
  // A library's videos show when it is not locked, or this caller has unlocked it.
  seesLibrary: (libraryId: number) => boolean
  // Which of these titles, seasons and episodes show: those a library this caller sees holds a file of.
  seenItems: (itemIds: readonly number[]) => ReadonlySet<number>
  // Whether what a route's id names may show; an id that names nothing is the route's to refuse.
  sees: (args: SeesProps) => boolean
}

type Request = Pick<FastifyRequest, 'headers'>

// How unlocking went: a cookie to set, or why not with the status to say it with.
export type Unlocking =
  | { ok: true; cookie: string }
  | { ok: false; status: 401 | 429 | 503; message: string }

// How long unlocking pauses once the wrong PINs allowed are used up.
const PIN_PAUSE_MS = 4 * 60 * 60_000
const TOO_MANY_PINS = 'Too many wrong PINs. Unlocking is paused.'

// What the unlock cookie names for a caller no account is behind: the browser of a server without accounts.
const NO_ACCOUNT = ''
const COOKIE_PARTS = 3
// An unlocked browser stays so this long, or until it locks again or the server restarts.
const SESSION_MS = 12 * 60 * 60_000

// With nothing locked, or the PIN entered: everything shows, and nothing more is looked up.
const EVERYTHING: Viewer = {
  listsLibrary: () => true,
  seesLibrary: () => true,
  seenItems: (itemIds) => new Set(itemIds),
  sees: () => true,
}

type LockServiceStateProps = { request: Request }

type LockServiceUnlockProps = { pin: string; request: Request }

type LockServiceViewerProps = { request: Request }

type LockServiceHiddenLibrariesProps = { request: Request }

type LockServiceUnlockNeedOfProps = { mediaId: number }

type LockServiceAccountIdOfProps = { request: Request }

type LockServiceIsOwnerOrLegacyProps = { request: Request }

type LockServiceUnlockedUntilProps = { request: Request }

type LockServiceIsUnlockedProps = { request: Request }

type LockServiceCookieUntilProps = { request: Request }

type LockServiceCookieOfProps = { value: string; maxAgeSeconds: number | null }

type LockServiceRelockProps = { request: Request }

/**
 * Keeps locked libraries behind the server's PIN. Entering it gives the
 * browser a session cookie signed with a key that lives only as long as
 * the process, and naming the account that entered it, so another account
 * on the same browser inherits nothing. Without a PIN set, locked libraries
 * stay shut: forgetting the setting never opens them. Whoever cannot manage
 * raven, a member once accounts are ready or a browser the admin lock holds
 * before, has the PIN open nothing, and locked libraries are left out
 * altogether.
 */
@Injectable()
export class LockService {
  private readonly key = randomBytes(32)
  private readonly tries: WrongTries
  private readonly relocked = new Subject<string>()

  /**
   * The account each relock is for, as it happens, so the account tickets
   * and passes it minted past the PIN let go of the unlock. A browser
   * without accounts relocks only its own cookie, and nothing is told.
   */
  readonly relocks: Observable<string> = this.relocked.asObservable()

  constructor(
    @Inject(SERVER_CONFIG) private readonly config: ServerConfig,
    @Inject(LibrariesRepository) private readonly libraries: Pick<LibrariesRepository, 'lockedIds'>,
    @Inject(MediaIndex) private readonly index: Pick<MediaIndex, 'libraryOf'>,
    @Inject(MetadataRepository)
    private readonly metadata: Pick<MetadataRepository, 'librariesHoldingEach'>,
    @Inject(Management) private readonly management: Pick<Management, 'canManage' | 'isLegacy'>,
    @Inject(AuthSessions) private readonly sessions: Pick<AuthSessions, 'callerOf'>,
    @Inject(MusicRepository) private readonly music: Pick<MusicRepository, 'libraryOfAlbum'>,
    @Inject(SettingsRepository) settings: Pick<SettingsRepository, 'pinTries' | 'setPinTries'>,
  ) {
    // Kept in the database, so neither a restart nor a release hands a guesser a fresh set of tries.
    this.tries = new WrongTries({
      tries: config.libraryPinTries,
      waitMs: PIN_PAUSE_MS,
      store: {
        read: () => settings.pinTries(),
        write: (tried) => settings.setPinTries(tried),
      },
    })
  }

  get available(): boolean {
    return this.config.libraryPin != null
  }

  state({ request }: LockServiceStateProps): LockState {
    if (!this.isOwnerOrLegacy({ request })) return { available: false, unlocked: false }
    return {
      available: this.available,
      unlocked: this.isUnlocked({ request }),
      triesAllowed: this.config.libraryPinTries,
      triesLeft: this.tries.left,
      pausedUntil: this.tries.pausedUntil,
    }
  }

  // Throws 403 `not_owner` for an account that is not the owner, before the PIN is even looked at.
  unlock({ pin, request }: LockServiceUnlockProps): Unlocking {
    if (!this.isOwnerOrLegacy({ request })) throw authFailure(AUTH_REFUSALS.notOwner)
    const expected = this.config.libraryPin
    if (expected == null) {
      return { ok: false, status: 503, message: "Set LIBRARY_PIN in raven's .env to unlock." }
    }
    if (this.tries.isWaiting) {
      return { ok: false, status: 429, message: TOO_MANY_PINS }
    }
    if (!sameSecret({ given: pin, expected })) {
      if (this.tries.fail()) return { ok: false, status: 429, message: TOO_MANY_PINS }
      return { ok: false, status: 401, message: 'That PIN is not right.' }
    }
    this.tries.succeed()
    const payload = `${Date.now() + SESSION_MS}.${this.accountIdOf({ request })}`
    return {
      ok: true,
      cookie: this.cookieOf({ value: `${payload}.${this.sign(payload)}`, maxAgeSeconds: null }),
    }
  }

  /**
   * Shuts the locked libraries again for this caller: the cookie that
   * forgets its session, and, for an account, word to `relocks`.
   */
  relock({ request }: LockServiceRelockProps): string {
    const accountId = this.accountIdOf({ request })
    if (accountId !== NO_ACCOUNT) this.relocked.next(accountId)
    return this.cookieOf({ value: '', maxAgeSeconds: 0 })
  }

  /**
   * Whether media `mediaId` needs the PIN to open, asked later: its library
   * is found now, and whether that library is locked is read at each ask,
   * since a library may be locked or opened in between. A media no library
   * holds needs nothing, as `viewer` lets it show.
   */
  unlockNeedOf({ mediaId }: LockServiceUnlockNeedOfProps): () => boolean {
    const libraryId = this.index.libraryOf(mediaId)
    return () => libraryId != null && this.libraries.lockedIds().has(libraryId)
  }

  viewer({ request }: LockServiceViewerProps): Viewer {
    const locked = this.libraries.lockedIds()
    if (locked.size === 0 || this.isUnlocked({ request })) return EVERYTHING
    const isHidden = !this.management.canManage({ request })
    const listsLibrary = (libraryId: number): boolean => !isHidden || !locked.has(libraryId)
    const seesLibrary = (libraryId: number): boolean => !locked.has(libraryId)
    /**
     * Read in one statement however many are asked for. An item no library holds is one a type
     * change or rescan left waiting; it may be a locked library's, so it is left out.
     */
    const seenItems = (itemIds: readonly number[]): ReadonlySet<number> =>
      new Set(
        [...this.metadata.librariesHoldingEach(itemIds)].flatMap(([itemId, holding]) =>
          holding.some(seesLibrary) ? [itemId] : [],
        ),
      )
    const sees = ({ privacy, id }: SeesProps): boolean => {
      switch (privacy) {
        case PRIVACIES.library:
          return seesLibrary(id)
        case PRIVACIES.media: {
          const libraryId = this.index.libraryOf(id)
          return libraryId == null || seesLibrary(libraryId)
        }
        case PRIVACIES.item:
          return seenItems([id]).has(id)
        case PRIVACIES.album: {
          const libraryId = this.music.libraryOfAlbum(id)
          return libraryId == null || seesLibrary(libraryId)
        }
        default: {
          const unknown: never = privacy
          return unknown
        }
      }
    }
    return { listsLibrary, seesLibrary, seenItems, sees }
  }

  /**
   * The locked libraries this caller may not see: every one until its PIN is entered, none once
   * it is. What they hold (its favourites, its tracks) stays out of the caller's lists.
   */
  hiddenLibraries({ request }: LockServiceHiddenLibrariesProps): number[] {
    const { seesLibrary } = this.viewer({ request })
    return [...this.libraries.lockedIds()].filter((libraryId) => !seesLibrary(libraryId))
  }

  // The unlock cookie: scoped to the API, out of reach of scripts, and never sent from another site.
  private cookieOf({ value, maxAgeSeconds }: LockServiceCookieOfProps): string {
    return serializeCookie({
      name: SERVER_COOKIES.unlock,
      value,
      path: UNLOCK_COOKIE_PATH,
      maxAgeSeconds,
      domain: null,
      sameSite: SAME_SITE.strict,
      isSecure: false,
    })
  }

  private sign(payload: string): string {
    return createHmac('sha256', this.key).update(payload).digest('base64url')
  }

  // The account id the unlock cookie names for the request: none for a server without accounts or an unbound request.
  private accountIdOf({ request }: LockServiceAccountIdOfProps): string {
    return accountOf(this.sessions.callerOf({ request }))?.id ?? NO_ACCOUNT
  }

  // Whether the PIN is this caller's to enter: the owner once accounts are ready, anyone before.
  private isOwnerOrLegacy({ request }: LockServiceIsOwnerOrLegacyProps): boolean {
    return this.management.isLegacy() || this.management.canManage({ request })
  }

  /**
   * Until when this caller has the PIN entered, or null when it has not:
   * its unlock cookie's expiry, or for an account ticket the unlock its
   * owner minted it under, whichever holds longer. Only a caller who may
   * manage raven is ever unlocked.
   */
  unlockedUntil({ request }: LockServiceUnlockedUntilProps): number | null {
    if (!this.management.canManage({ request })) return null
    const caller = this.sessions.callerOf({ request })
    const now = Date.now()
    const holding = [
      caller.kind === CALLERS.ticket ? caller.unlockedUntil : null,
      this.cookieUntil({ request }),
    ].filter((until): until is number => until !== null && until > now)
    return holding.length === 0 ? null : Math.max(...holding)
  }

  private isUnlocked({ request }: LockServiceIsUnlockedProps): boolean {
    return this.unlockedUntil({ request }) !== null
  }

  /**
   * The expiry the unlock cookie is signed with, when it names this
   * caller's own account. A cookie from before it named an account has two
   * parts and counts for nothing.
   */
  private cookieUntil({ request }: LockServiceCookieUntilProps): number | null {
    const parts =
      readCookie({
        header: request.headers[AUTH_HEADERS.cookie],
        name: SERVER_COOKIES.unlock,
      })?.split('.') ?? []
    if (parts.length !== COOKIE_PARTS) return null
    const [expires = '', accountId = '', signature = ''] = parts
    const isSigned =
      sameSecret({ given: accountId, expected: this.accountIdOf({ request }) }) &&
      sameSecret({ given: signature, expected: this.sign(`${expires}.${accountId}`) })
    return isSigned ? Number(expires) : null
  }
}
