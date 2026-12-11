import {
  AUTH_CONFIG_STATES,
  AUTH_COOKIE,
  AUTH_PATHS,
  RECOVER_PATH,
  isString,
  object,
} from '@raven/core'
import { HTTP_STATUSES } from '@shared/http'

const READY_CONFIG = {
  state: AUTH_CONFIG_STATES.ready,
  supabaseUrl: 'https://project.test',
  publishableKey: 'sb_publishable_test',
  webUrl: 'https://raven.test',
  cookieName: AUTH_COOKIE,
} as const

const isResetRequest = object({ email: isString })

type FetchInput = Parameters<typeof fetch>[0]
type FetchInit = Parameters<typeof fetch>[1]

type Held = { status: number; asked: readonly string[] }

const emailOf = (init: FetchInit): string | null => {
  const body: unknown = typeof init?.body === 'string' ? JSON.parse(init.body) : null
  return isResetRequest(body) ? body.email : null
}

/**
 * A Raven server and its Supabase project that email password resets, for a test to stand in for
 * the platform's `fetch`: it keeps every address a reset was asked for (`asked`) and answers each
 * with the status `answerWith` set last, 200 until then. Any other path is not found.
 */
export const fakePasswordResetServer = () => {
  const held: Held = { status: HTTP_STATUSES.ok, asked: [] }
  return {
    fetch: async (input: FetchInput, init?: FetchInit): Promise<Response> => {
      const { pathname } = new URL(String(input))
      if (pathname === AUTH_PATHS.config) return Response.json(READY_CONFIG)
      if (pathname !== RECOVER_PATH) {
        return Response.json({}, { status: HTTP_STATUSES.notFound })
      }
      const email = emailOf(init)
      held.asked = email === null ? held.asked : [...held.asked, email]
      return Response.json({}, { status: held.status })
    },
    asked: (): readonly string[] => held.asked,
    answerWith: (status: number): void => {
      held.status = status
    },
    reset: (): void => {
      held.status = HTTP_STATUSES.ok
      held.asked = []
    },
  }
}
