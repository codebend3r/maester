import {
  ACCOUNT_RPC_PATH,
  AUTH_CONFIG_STATES,
  AUTH_COOKIE,
  AUTH_PATHS,
  type AuthConfig,
  DEVICE_CLAIM_STATUSES,
  type DeviceClaim,
  DEVICE_SIGN_IN_FUNCTION_PATH,
  DEVICE_SIGN_IN_RPCS,
} from '@raven/core'
import { HTTP_METHODS, HTTP_STATUSES } from '@shared/server'
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'

/**
 * The code the fixture's sign-in hands out, which the touch flow reads off the screen as
 * `BCDF-GHJK`, and how long it stands and how often the screen asks after it, in seconds.
 */
const STARTED = {
  device_code: 'fixture-device',
  user_code: 'BCDFGHJK',
  expires_in: 600,
  poll_interval: 5,
}

// Where a flow switches the scanned sign-in on (POST) and off again (DELETE).
const SWITCH_PATH = '/__fixture/device-sign-in'

type AnswerProps = { origin: string }

// What each call a sign-in screen makes is answered with while the switch is on, by its method and path.
const answersOf = ({ origin }: AnswerProps) => ({
  [`${HTTP_METHODS.get} ${AUTH_PATHS.config}`]: {
    state: AUTH_CONFIG_STATES.ready,
    supabaseUrl: origin,
    publishableKey: 'fixture-publishable-key',
    webUrl: origin,
    cookieName: AUTH_COOKIE,
  } satisfies AuthConfig,
  [`${HTTP_METHODS.post} ${ACCOUNT_RPC_PATH}${DEVICE_SIGN_IN_RPCS.start}`]: [STARTED],
  // Nobody approves the fixture's code, so the screen keeps showing it.
  [`${HTTP_METHODS.post} ${DEVICE_SIGN_IN_FUNCTION_PATH}`]: {
    status: DEVICE_CLAIM_STATUSES.pending,
  } satisfies DeviceClaim,
})

type SwitchableDeviceSignInProps = { instance: FastifyInstance; origin: string }

/**
 * Signing in by a scanned code on the accountless fixture, for the device app's touch flow
 * (`apps/raven/app/e2e/signInScan.yaml`): off until a flow posts to `SWITCH_PATH`, so every other
 * flow and suite keeps a server with accounts off. While it is on, the auth config says accounts
 * are ready with the fixture's own origin as the Supabase project and the web, a started sign-in
 * answers `STARTED` and its claim stays pending; a DELETE puts the server back as it was.
 */
export const switchableDeviceSignIn = ({ instance, origin }: SwitchableDeviceSignInProps) => {
  const answers = answersOf({ origin })
  let isOn = false
  instance.addHook('onRequest', async (request: FastifyRequest, reply: FastifyReply) => {
    const path = new URL(request.url, origin).pathname
    if (path === SWITCH_PATH) {
      isOn = request.method === HTTP_METHODS.post
      return reply.code(HTTP_STATUSES.noContent).send()
    }
    const answer = answers[`${request.method} ${path}`]
    if (!isOn || answer === undefined) return undefined
    return reply.send(answer)
  })
}
