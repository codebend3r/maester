import { Inject, Injectable } from '@nestjs/common'
import { AUTH_REFUSALS, MEMBER_STATUSES, type Account } from '@raven/core'
import { type Observable, Subject } from 'rxjs'
import type { PassGrant } from '@/auth/accountPasses'
import { INTEGRITY_FAILURES, IntegrityFailure, authFailure } from '@/auth/authFailure'
import { MembershipLookups } from '@/auth/membershipLookups'
import type { createTokenVerifier } from '@/auth/tokenVerifier'

export const AUTH_VERIFY = Symbol('AUTH_VERIFY')
export const CALLERS = { legacy: 'legacy', session: 'session', ticket: 'ticket' } as const

type Session = Awaited<ReturnType<AuthSessions['authenticate']>>
// What a ticket's caller keeps of the session it stands for: only the account, never its token.
type TicketSession = Pick<Session, 'account'>
/**
 * Who a request comes from: the legacy browser of a server without
 * accounts, a session from Bearer or the cookie, or an account ticket with
 * the session it was minted from and, when the owner minted it past the
 * PIN, until when that unlock holds; `isPermitted` when it was minted with
 * a download permit.
 */
export type Caller =
  | { kind: typeof CALLERS.legacy }
  | { kind: typeof CALLERS.session; session: Session; isBearer: boolean }
  | {
      kind: typeof CALLERS.ticket
      session: TicketSession
      unlockedUntil: number | null
      isPermitted: boolean
    }

const LEGACY: Caller = { kind: CALLERS.legacy }

// The account a caller stands for, by session or ticket; none for the legacy browser.
export const accountOf = (caller: Caller): Account | null =>
  caller.kind === CALLERS.legacy ? null : caller.session.account

// How many accounts' freshest tokens are held at once; past it the others soonest to expire go first.
export const REMEMBERED_ACCOUNTS = 4096

type Freshest = Pick<Session, 'token' | 'expiresAt'>

export const requireApproved = (account: Account): void => {
  switch (account.status) {
    case MEMBER_STATUSES.approved:
      return
    case MEMBER_STATUSES.pending:
      throw authFailure(AUTH_REFUSALS.pending)
    case MEMBER_STATUSES.revoked:
      throw authFailure(AUTH_REFUSALS.revoked)
    case MEMBER_STATUSES.suspended:
      throw authFailure(AUTH_REFUSALS.suspended)
    default: {
      const unreachable: never = account.status
      throw new Error(`Unknown membership: ${unreachable}`)
    }
  }
}

type AuthSessionsAuthenticateProps = { token: string }

type AuthSessionsFreshestForProps = {
  accountId: string
  // How much longer the token must live, for a caller that has none rather than one about to expire.
  livesFor?: number
}

type AuthSessionsReleaseProps = { accountId: string }

type AuthSessionsMakeRoomProps = { now: number }

type AuthSessionsBindSessionProps = {
  request: object
  session: Session
  isBearer: boolean
}

type AuthSessionsBindTicketProps = { request: object; grant: PassGrant }

type AuthSessionsCallerOfProps = { request: object }

type AuthSessionsSessionOfProps = { request: object }

@Injectable()
export class AuthSessions {
  private readonly callers = new WeakMap<object, Caller>()
  private readonly freshest = new Map<string, Freshest>()
  private readonly released = new Subject<string>()

  /**
   * The account each `release` is for, as it happens, so a download carrying
   * on with no live token ends with its account's access.
   */
  readonly releases: Observable<string> = this.released.asObservable()

  constructor(
    @Inject(AUTH_VERIFY) private readonly verify: ReturnType<typeof createTokenVerifier>,
    @Inject(MembershipLookups) private readonly lookups: Pick<MembershipLookups, 'current'>,
  ) {}

  async authenticate({ token }: AuthSessionsAuthenticateProps) {
    const identity = await this.verify({ token })
    const account = await this.lookups.current({ token })
    if (account === null) throw authFailure(AUTH_REFUSALS.pending)
    if (account.id !== identity.id)
      throw new IntegrityFailure({ failure: INTEGRITY_FAILURES.accountMismatch })
    const session = { account, token, expiresAt: identity.expiresAt }
    this.remember(session)
    return session
  }

  /**
   * Keeps `token` as an approved account's freshest when it outlives the
   * one held, so an open response stays open for as long as its account
   * keeps calling with live tokens. Only approved accounts are held, so
   * sign-ups waiting for approval cannot crowd them out. It runs on every
   * signed-in request, so it touches one entry, and only a new account
   * arriving at a full map pays for a pass over it (`makeRoom`).
   */
  remember({ account, token, expiresAt }: Session): void {
    const now = Date.now()
    if (account.status !== MEMBER_STATUSES.approved || expiresAt <= now) return
    const held = this.freshest.get(account.id)
    if (held !== undefined && held.expiresAt >= expiresAt) return
    if (held === undefined && this.freshest.size >= REMEMBERED_ACCOUNTS) this.makeRoom({ now })
    this.freshest.set(account.id, { token, expiresAt })
  }

  // Drops the expired entries, then, if the map is still full, the one soonest to expire.
  private makeRoom({ now }: AuthSessionsMakeRoomProps): void {
    const entries = [...this.freshest]
    entries
      .filter(([, entry]) => entry.expiresAt <= now)
      .forEach(([id]) => this.freshest.delete(id))
    if (this.freshest.size < REMEMBERED_ACCOUNTS) return
    const [soonestId] = entries.reduce((soonest, entry) =>
      entry[1].expiresAt < soonest[1].expiresAt ? entry : soonest,
    )
    this.freshest.delete(soonestId)
  }

  // The token with the latest expiry seen for the account, or null when none lives past `livesFor`.
  freshestFor({ accountId, livesFor = 0 }: AuthSessionsFreshestForProps): Freshest | null {
    const held = this.freshest.get(accountId)
    return held !== undefined && held.expiresAt > Date.now() + livesFor ? held : null
  }

  // Lets go of the token held for the account, once it is known to be no longer approved.
  release({ accountId }: AuthSessionsReleaseProps): void {
    this.freshest.delete(accountId)
    this.released.next(accountId)
  }

  bindSession({ request, session, isBearer }: AuthSessionsBindSessionProps): void {
    this.callers.set(request, { kind: CALLERS.session, session, isBearer })
  }

  /**
   * Binds the caller a redeemed ticket, or an account pass, stands for: the
   * account of the session it was minted from, rechecked, and its unlock.
   */
  bindTicket({ request, grant }: AuthSessionsBindTicketProps): void {
    this.callers.set(request, {
      kind: CALLERS.ticket,
      session: { account: grant.account },
      unlockedUntil: grant.unlockedUntil,
      isPermitted: grant.isPermitted,
    })
  }

  // The caller the account gate bound to `request`; the legacy browser when it bound none.
  callerOf({ request }: AuthSessionsCallerOfProps): Caller {
    return this.callers.get(request) ?? LEGACY
  }

  sessionOf({ request }: AuthSessionsSessionOfProps): Session {
    const caller = this.callerOf({ request })
    if (caller.kind !== CALLERS.session) throw authFailure(AUTH_REFUSALS.signedOut)
    return caller.session
  }
}
