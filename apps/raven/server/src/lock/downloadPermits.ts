import { createHmac } from 'node:crypto'
import { Inject, Injectable, SetMetadata } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { DOWNLOAD_PERMIT_HEADER, type DownloadPermit } from '@raven/core'
import { sameSecret } from '@shared/server'
import type { FastifyRequest } from 'fastify'
import { AUTH_ENCODINGS } from '@/auth/accessToken'
import { PASS_KINDS, passKindOf } from '@/auth/accountPasses'
import { AuthSessions, CALLERS, accountOf } from '@/auth/authSessions'
import { Management } from '@/auth/management'
import { headerOf } from '@/http'
import { LockService, PRIVACIES } from '@/lock/lockService'
import { MediaIndex } from '@/media/mediaIndex'
import type { MarkTargets } from '@/routeMarks'
import { SettingsRepository } from '@/settings/settingsRepository'

// How long a permit lets its download carry on: a month, so a long queue outlives a holiday.
export const DOWNLOAD_PERMIT_MS = 30 * 24 * 60 * 60 * 1000

// Whom a permit names on a server without accounts, where no account is behind any request.
const NO_ACCOUNT = ''

const SEPARATOR = '.'

const PERMIT_ROUTE = Symbol('PERMIT_ROUTE')

/**
 * Marks a route a download permit opens past the PIN lock: the ones a
 * download asks before its bytes, for its ticket, its copy and its tracks.
 * What it answers must be about the one media its `:id` names.
 */
export const OpenedByPermit = () => SetMetadata(PERMIT_ROUTE, true)

const decorators = new Reflector()

const isOpenedByPermit = (targets: MarkTargets): boolean =>
  !!decorators.getAllAndOverride<unknown>(PERMIT_ROUTE, targets)

type Request = Pick<FastifyRequest, 'headers'>

type SignProps = { accountId: string; mediaId: number; expiresAt: number }

type DownloadPermitsIssueProps = {
  request: Request
  mediaIds: readonly number[]
  now?: number
}

type DownloadPermitsHoldsProps = { request: Request; mediaId: number; now?: number }

type DownloadPermitsOpensProps = { request: Request; mediaId: number; targets: MarkTargets }

/**
 * Leave to finish a download after its library locks again. A device asks
 * for a permit while its viewer can see the media, so for a locked library
 * only past the PIN, and sends it with the calls that download makes later.
 * It is signed, not stored: it names one account, one media and its expiry,
 * so it opens nothing for anyone else, nothing but that media, and nothing
 * without the account's own sign-in, which the account gate has checked by
 * the time a permit is read. It never lists or plays the library, and never
 * lets a member past a lock, whose libraries they never see.
 */
@Injectable()
export class DownloadPermits {
  constructor(
    @Inject(SettingsRepository)
    private readonly settings: Pick<SettingsRepository, 'downloadSecret'>,
    @Inject(AuthSessions) private readonly sessions: Pick<AuthSessions, 'callerOf'>,
    @Inject(Management) private readonly management: Pick<Management, 'canManage'>,
    @Inject(LockService) private readonly lock: Pick<LockService, 'viewer' | 'unlockNeedOf'>,
    @Inject(MediaIndex) private readonly index: Pick<MediaIndex, 'fileOf'>,
  ) {}

  // A permit for each of `mediaIds` this caller may see now; any other is left out, as if missing.
  issue({ request, mediaIds, now = Date.now() }: DownloadPermitsIssueProps): DownloadPermit[] {
    const viewer = this.lock.viewer({ request })
    const accountId = this.accountIdOf(request)
    const expiresAt = now + DOWNLOAD_PERMIT_MS
    return [...new Set(mediaIds)]
      .filter(
        (id) => this.index.fileOf(id) !== null && viewer.sees({ privacy: PRIVACIES.media, id }),
      )
      .map((mediaId) => ({
        mediaId,
        token: [expiresAt, this.sign({ accountId, mediaId, expiresAt })].join(SEPARATOR),
        expiresAt,
        isLocked: this.lock.unlockNeedOf({ mediaId })(),
      }))
  }

  // Whether `request` carries a live permit of its own account's for media `mediaId`.
  holds({ request, mediaId, now = Date.now() }: DownloadPermitsHoldsProps): boolean {
    const [expiry = '', signature = '', ...rest] = headerOf(
      request.headers[DOWNLOAD_PERMIT_HEADER],
    ).split(SEPARATOR)
    const expiresAt = Number(expiry)
    if (rest.length > 0 || !Number.isSafeInteger(expiresAt) || expiresAt <= now) return false
    const accountId = this.accountIdOf(request)
    return sameSecret({
      given: signature,
      expected: this.sign({ accountId, mediaId, expiresAt }),
    })
  }

  /**
   * Whether a download's leave opens this route for media `mediaId` though
   * its library is locked to the caller: a permit on the routes marked for
   * one, or a ticket minted with one on the routes that send the bytes.
   * Only for whoever may enter the PIN: a library locked since a member
   * asked is gone for them, permit or not.
   */
  opens({ request, mediaId, targets }: DownloadPermitsOpensProps): boolean {
    if (!this.management.canManage({ request })) return false
    const caller = this.sessions.callerOf({ request })
    if (caller.kind === CALLERS.ticket) {
      return caller.isPermitted && passKindOf(targets) === PASS_KINDS.ticket
    }
    return isOpenedByPermit(targets) && this.holds({ request, mediaId })
  }

  private accountIdOf(request: Request): string {
    return accountOf(this.sessions.callerOf({ request }))?.id ?? NO_ACCOUNT
  }

  private sign({ accountId, mediaId, expiresAt }: SignProps): string {
    return createHmac('sha256', this.settings.downloadSecret())
      .update([accountId, mediaId, expiresAt].join(SEPARATOR))
      .digest(AUTH_ENCODINGS.base64url)
  }
}
