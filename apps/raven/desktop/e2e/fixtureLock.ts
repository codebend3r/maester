import type { IncomingMessage, ServerResponse } from 'node:http'
import { ADMIN_LOCK_STATES, ROUTES, SERVER_COOKIES } from '@raven/core'
import { fieldOf, sendJson, tokenOf } from '@/e2e/fixtureHttp'
import { cookiesOf } from '@/e2e/fixtureRequests'

// The lock routes the fixture answers.
export const FIXTURE_LOCK_PATHS = {
  lock: ROUTES.getLock.path,
  unlock: ROUTES.unlock.path,
  admin: ROUTES.getAdminLock.path,
  adminUnlock: ROUTES.unlockAdmin.path,
} as const

// `METHOD path` for the lock routes, as `answer` reads a request.
const LOCK_ROUTES = {
  lock: `${ROUTES.getLock.method} ${ROUTES.getLock.path}`,
  unlock: `${ROUTES.unlock.method} ${ROUTES.unlock.path}`,
  admin: `${ROUTES.getAdminLock.method} ${ROUTES.getAdminLock.path}`,
  adminUnlock: `${ROUTES.unlockAdmin.method} ${ROUTES.unlockAdmin.path}`,
} as const

export const FIXTURE_ADMIN_KINDS = {
  off: 'off',
  password: 'password',
  noPassword: 'noPassword',
} as const

/**
 * The admin lock as this browser meets it:
 * - `off`: off for this browser, as after an admin unlock (a server with a password).
 * - `password`: on until `POST /api/admin/unlock` with `password` sets `raven_admin`.
 * - `noPassword`: a server with no `ADMIN_PASSWORD`, where it is on for everyone for good,
 *   so a locked title answers 404 whatever PIN went in.
 */
export type FixtureAdmin =
  | { kind: typeof FIXTURE_ADMIN_KINDS.off }
  | { kind: typeof FIXTURE_ADMIN_KINDS.password; password: string }
  | { kind: typeof FIXTURE_ADMIN_KINDS.noPassword }

const UNLOCK_COOKIE = SERVER_COOKIES.unlock
const ADMIN_COOKIE = SERVER_COOKIES.admin
const COOKIE_ATTRIBUTES = 'Path=/api; HttpOnly; SameSite=Strict'
const ADMIN_MAX_AGE_S = 34_560_000
// The admin password's `WrongTries` on the server: five wrong in a row make every try wait a minute, the right one too.
const WRONG_TRIES = 5
const WRONG_WAIT_MS = 60_000
const NO_PASSWORD = "Set ADMIN_PASSWORD in raven's .env to turn the admin lock off."
const LOCKED_MESSAGE = 'This library is locked.'

type Tries = { failed: number; waitUntil: number }

const NO_TRIES: Tries = { failed: 0, waitUntil: 0 }

type AfterWrongProps = { tries: Tries; now: number }

const afterWrong = ({ tries, now }: AfterWrongProps): Tries =>
  tries.failed + 1 < WRONG_TRIES
    ? { failed: tries.failed + 1, waitUntil: tries.waitUntil }
    : { failed: 0, waitUntil: now + WRONG_WAIT_MS }

type AnswerLockProps = {
  request: IncomingMessage
  response: ServerResponse
  body: string | null
}

type IsHeldBackProps = {
  request: IncomingMessage
  response: ServerResponse
  missing: string
}

// The PIN lock and the admin lock over the fixture's locked library, as the server's `LockService`.
export type FixtureLock = {
  // Answers a request to one of the lock routes; false, answering nothing, for any other.
  answer: (input: AnswerLockProps) => boolean
  // Whether this browser may see what sits in the locked library.
  canSee: (request: IncomingMessage) => boolean
  /**
   * Answers for what sits in the locked library when this browser may not see it, as the
   * server's `LockGuard` does: 404 while the admin lock holds, so nothing asks for the PIN,
   * else 423. False, answering nothing, when it may see it.
   */
  isHeldBack: (input: IsHeldBackProps) => boolean
  // Every cookie value it has handed out, unlock and admin, kept past a relock.
  issued: () => readonly string[]
  // Forgets every unlock, as a server restart does.
  relock: () => void
}

type CreateFixtureLockProps = {
  pin: string
  isLocked: boolean
  admin: FixtureAdmin
  now: () => number
}

export const createFixtureLock = ({
  pin,
  isLocked,
  admin,
  now,
}: CreateFixtureLockProps): FixtureLock => {
  // A restart forgets `unlocks` but not `admins`: the admin cookie outlives the process.
  let unlocks: ReadonlySet<string> = new Set()
  let admins: ReadonlySet<string> = new Set()
  let issued: readonly string[] = []
  let pinTries = NO_TRIES
  let adminTries = NO_TRIES

  const adminHolds = (cookies: ReadonlyMap<string, string>): boolean => {
    switch (admin.kind) {
      case FIXTURE_ADMIN_KINDS.off:
        return false
      case FIXTURE_ADMIN_KINDS.noPassword:
        return true
      case FIXTURE_ADMIN_KINDS.password:
        return !admins.has(cookies.get(ADMIN_COOKIE) ?? '')
      default: {
        const unreachable: never = admin
        return unreachable
      }
    }
  }

  const adminLockOf = (cookies: ReadonlyMap<string, string>) => {
    switch (admin.kind) {
      case FIXTURE_ADMIN_KINDS.off:
        return { state: ADMIN_LOCK_STATES.off }
      case FIXTURE_ADMIN_KINDS.noPassword:
        return { state: ADMIN_LOCK_STATES.on, available: false }
      case FIXTURE_ADMIN_KINDS.password:
        return adminHolds(cookies)
          ? { state: ADMIN_LOCK_STATES.on, available: true }
          : { state: ADMIN_LOCK_STATES.off }
      default: {
        const unreachable: never = admin
        return unreachable
      }
    }
  }

  // As the server's `LockService`: the PIN opens nothing while the admin lock holds.
  const isUnlocked = (cookies: ReadonlyMap<string, string>) =>
    unlocks.has(cookies.get(UNLOCK_COOKIE) ?? '') && !adminHolds(cookies)

  const canSeeWith = (cookies: ReadonlyMap<string, string>) => !isLocked || isUnlocked(cookies)

  const isHeldBack = ({ request, response, missing }: IsHeldBackProps): boolean => {
    const cookies = cookiesOf(request)
    if (canSeeWith(cookies)) return false
    const isHidden = adminHolds(cookies)
    sendJson({
      response,
      status: isHidden ? 404 : 423,
      body: { message: isHidden ? missing : LOCKED_MESSAGE },
    })
    return true
  }

  type AnswerUnlockProps = { response: ServerResponse; body: string | null }

  const answerUnlock = ({ response, body }: AnswerUnlockProps) => {
    if (now() < pinTries.waitUntil) {
      return sendJson({
        response,
        status: 429,
        body: { message: 'Too many wrong PINs. Try again in a minute.' },
      })
    }
    if (fieldOf({ body, name: 'pin' }) === pin) {
      pinTries = { ...pinTries, failed: 0 }
      const token = tokenOf()
      unlocks = new Set([...unlocks, token])
      issued = [...issued, token]
      return sendJson({
        response,
        status: 200,
        body: { available: true, unlocked: true },
        cookie: `${UNLOCK_COOKIE}=${token}; ${COOKIE_ATTRIBUTES}`,
      })
    }
    pinTries = afterWrong({ tries: pinTries, now: now() })
    return sendJson({ response, status: 401, body: { message: 'That PIN is not right.' } })
  }

  const answerAdminUnlock = ({ response, body }: AnswerUnlockProps) => {
    switch (admin.kind) {
      case FIXTURE_ADMIN_KINDS.noPassword:
        return sendJson({ response, status: 503, body: { message: NO_PASSWORD } })
      // Already off for this browser: there is nothing to turn off.
      case FIXTURE_ADMIN_KINDS.off:
        return sendJson({ response, status: 200, body: { state: ADMIN_LOCK_STATES.off } })
      case FIXTURE_ADMIN_KINDS.password:
        break
      default: {
        const unreachable: never = admin
        return unreachable
      }
    }
    if (now() < adminTries.waitUntil) {
      return sendJson({
        response,
        status: 429,
        body: { message: 'Too many wrong passwords. Try again in a minute.' },
      })
    }
    if (fieldOf({ body, name: 'password' }) !== admin.password) {
      adminTries = afterWrong({ tries: adminTries, now: now() })
      return sendJson({ response, status: 401, body: { message: 'That password is not right.' } })
    }
    adminTries = { ...adminTries, failed: 0 }
    const token = tokenOf()
    admins = new Set([...admins, token])
    issued = [...issued, token]
    return sendJson({
      response,
      status: 200,
      body: { state: ADMIN_LOCK_STATES.off },
      cookie: `${ADMIN_COOKIE}=${token}; ${COOKIE_ATTRIBUTES}; Max-Age=${ADMIN_MAX_AGE_S}`,
    })
  }

  // Each lock route's answer, by `METHOD path`.
  const lockAnswers: ReadonlyMap<string, (input: AnswerLockProps) => void> = new Map([
    [
      LOCK_ROUTES.lock,
      ({ request, response }: AnswerLockProps) =>
        sendJson({
          response,
          status: 200,
          body: { available: true, unlocked: isUnlocked(cookiesOf(request)) },
        }),
    ],
    [LOCK_ROUTES.unlock, answerUnlock],
    [
      LOCK_ROUTES.admin,
      ({ request, response }: AnswerLockProps) =>
        sendJson({ response, status: 200, body: adminLockOf(cookiesOf(request)) }),
    ],
    [LOCK_ROUTES.adminUnlock, answerAdminUnlock],
  ])

  return {
    answer: (input) => {
      const found = lockAnswers.get(`${input.request.method ?? ''} ${input.request.url ?? ''}`)
      if (found === undefined) return false
      found(input)
      return true
    },
    canSee: (request) => canSeeWith(cookiesOf(request)),
    isHeldBack,
    issued: () => issued,
    relock: () => {
      unlocks = new Set()
    },
  }
}
