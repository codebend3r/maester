import { HttpException, Inject, Injectable, Logger } from '@nestjs/common'
import { AUTH_REFUSALS, isAuthRefusal } from '@raven/core'
import { NEVER, Observable, filter } from 'rxjs'
import { IntegrityFailure } from '@/auth/authFailure'
import { AuthSessions, CALLERS, accountOf, requireApproved } from '@/auth/authSessions'

export const ACCESS_RECHECK_MS = Symbol('ACCESS_RECHECK_MS')
// How often an open SSE or media response checks its account again (D4).
export const DEFAULT_ACCESS_RECHECK_MS = 60_000

/**
 * How long a token must still live for a permitted download's recheck to use
 * it: one that expires on the way would read as a refusal.
 */
const TOKEN_MARGIN_MS = 5_000

// What one recheck found: access, its loss, or no answer from the account infrastructure.
const RECHECKS = { allowed: 'allowed', ended: 'ended', unanswered: 'unanswered' } as const

type Recheck = (typeof RECHECKS)[keyof typeof RECHECKS]

// How a recheck reads a failure, and why.
type RecheckOutcome = { recheck: Recheck; reason: string }

/**
 * What a failed recheck means for the response. Only an outage keeps it,
 * since the response was already authorized; a refusal, an integrity
 * failure or any other error ends it.
 */
const recheckOf = (error: unknown): RecheckOutcome => {
  if (error instanceof IntegrityFailure) return { recheck: RECHECKS.ended, reason: error.failure }
  if (!(error instanceof HttpException)) {
    return { recheck: RECHECKS.ended, reason: error instanceof Error ? error.name : typeof error }
  }
  const refusal = error.getResponse()
  if (!isAuthRefusal(refusal)) return { recheck: RECHECKS.ended, reason: String(error.getStatus()) }
  return {
    recheck: refusal.reason === AUTH_REFUSALS.unavailable ? RECHECKS.unanswered : RECHECKS.ended,
    reason: refusal.reason,
  }
}

type AccessRechecksEndedProps = { request: object }

type AccessRechecksRecheckProps = { token: string }

/**
 * Whether `error` is an outage of the account infrastructure, which keeps
 * what was already authorized, rather than a refusal or an integrity
 * failure, which end it.
 */
export const isAccountOutage = (error: unknown): boolean =>
  recheckOf(error).recheck === RECHECKS.unanswered

/**
 * Checks the account behind a response that stays open, SSE or media bytes,
 * on a bounded interval. The token checked is the freshest the server has
 * seen for that account, so a client that keeps calling keeps its response,
 * and one gone quiet loses it when that token expires. A permitted download
 * is the exception: its app sleeps while the system fetches, so no token
 * comes, and it carries on until its pass's own deadline.
 */
@Injectable()
export class AccessRechecks {
  private readonly logger = new Logger(AccessRechecks.name)

  constructor(
    @Inject(AuthSessions)
    private readonly sessions: Pick<
      AuthSessions,
      'authenticate' | 'callerOf' | 'freshestFor' | 'releases'
    >,
    @Inject(ACCESS_RECHECK_MS) private readonly recheckMs: number,
  ) {}

  /**
   * Emits once, then completes, when the account behind `request` loses
   * access: a recheck refuses it, or no unexpired token for it is left. An
   * outage of the account infrastructure keeps the response and tries again
   * at the next tick, never past the last token's expiry. A download whose
   * ticket was minted with a permit is not ended by having no token left: it
   * is checked whenever there is one, and ends as its account is released. A
   * legacy caller never ends this way.
   */
  ended({ request }: AccessRechecksEndedProps): Observable<void> {
    const caller = this.sessions.callerOf({ request })
    const account = accountOf(caller)
    if (account === null) return NEVER
    const accountId = account.id
    const canGoQuiet = caller.kind === CALLERS.ticket && caller.isPermitted
    // The token to check with; one about to expire is none to a download that needs none.
    const livesFor = canGoQuiet ? TOKEN_MARGIN_MS : 0
    const liveToken = () => this.sessions.freshestFor({ accountId, livesFor })
    return new Observable<void>((subscriber) => {
      const timer: { handle: ReturnType<typeof setTimeout> | null } = { handle: null }
      const end = (): void => {
        subscriber.next()
        subscriber.complete()
      }
      const check = async (): Promise<void> => {
        const freshest = liveToken()
        if (freshest === null) return schedule()
        const recheck = await this.recheck({ token: freshest.token })
        if (subscriber.closed) return
        if (recheck === RECHECKS.ended) return end()
        schedule()
      }
      const schedule = (): void => {
        const freshest = liveToken()
        if (freshest === null && !canGoQuiet) return end()
        const expiresIn = (freshest?.expiresAt ?? Infinity) - Date.now()
        timer.handle = setTimeout(
          () => {
            check().catch(end)
          },
          Math.min(this.recheckMs, expiresIn),
        )
      }
      const release = this.sessions.releases.pipe(filter((id) => id === accountId)).subscribe(end)
      schedule()
      return () => {
        release.unsubscribe()
        if (timer.handle !== null) clearTimeout(timer.handle)
      }
    })
  }

  // The membership check one recheck makes, with a warning that names why when it fails.
  private async recheck({ token }: AccessRechecksRecheckProps): Promise<Recheck> {
    try {
      const session = await this.sessions.authenticate({ token })
      requireApproved(session.account)
      return RECHECKS.allowed
    } catch (error) {
      const { recheck, reason } = recheckOf(error)
      this.logger.warn(
        recheck === RECHECKS.ended
          ? `Ended an open response whose account lost access: ${reason}`
          : `Could not recheck an open response's account, keeping it: ${reason}`,
      )
      return recheck
    }
  }
}
