import {
  ACCOUNT_RPC_PATH,
  AUTH_CONFIG_STATES,
  AUTH_COOKIE,
  AUTH_PATHS,
  DEVICE_CLAIM_STATUSES,
  DEVICE_SIGN_IN_RPCS,
  type DeviceClaim,
  type DeviceSession,
  isRecord,
  isString,
} from '@raven/core'

const WEB_HOST = 'raven.test'
const WREN_WEB_HOST = 'wren.test'

const PENDING: DeviceClaim = { status: DEVICE_CLAIM_STATUSES.pending }

const START_PATH = `${ACCOUNT_RPC_PATH}${DEVICE_SIGN_IN_RPCS.start}`

// What the fake answers by path; any other path is the Edge Function's claim.
const ANSWERS: Record<string, unknown> = {
  [AUTH_PATHS.config]: {
    state: AUTH_CONFIG_STATES.ready,
    supabaseUrl: 'https://project.test',
    publishableKey: 'sb_publishable_test',
    webUrl: `https://${WEB_HOST}`,
    wrenWebUrl: `https://${WREN_WEB_HOST}`,
    cookieName: AUTH_COOKIE,
  },
  [START_PATH]: [
    { device_code: 'a'.repeat(64), user_code: 'BCDFGHJK', expires_in: 600, poll_interval: 0 },
  ],
}

type FetchInput = Parameters<typeof fetch>[0]

// The device a started sign-in names, from the call's own JSON.
const deviceNameIn = (body: unknown): string => {
  const sent: unknown = JSON.parse(String(body))
  if (!isRecord(sent) || !isString(sent.device_name)) throw new Error('A start names its device')
  return sent.device_name
}

/**
 * A raven server and its Supabase project that offer a TV a code to scan, for a test to stand in
 * for the platform's `fetch`: the code is `BCDF-GHJK`, approved at `address`, and it waits until
 * `approve` hands the next ask a session. `reset` makes it wait again and forgets who asked.
 */
export const fakeDeviceSignInServer = () => {
  const held: { claim: DeviceClaim; started: readonly string[] } = { claim: PENDING, started: [] }
  return {
    // The approve page as Raven's TV shows it.
    address: `${WEB_HOST}/link`,
    // The approve page as Wren's TV and tablet show it, on Wren's own web app.
    wrenAddress: `${WREN_WEB_HOST}/link`,
    // The code as the TV says it aloud.
    spokenCode: 'B C D F G H J K',
    // The name each code was started for, in order: one a code shown.
    started: (): readonly string[] => held.started,
    fetch: async (input: FetchInput, init?: RequestInit): Promise<Response> => {
      const { pathname } = new URL(String(input))
      if (pathname === START_PATH) held.started = [...held.started, deviceNameIn(init?.body)]
      return Response.json(ANSWERS[pathname] ?? held.claim)
    },
    reset: (): void => {
      held.claim = PENDING
      held.started = []
    },
    approve: (session: DeviceSession): void => {
      held.claim = { status: DEVICE_CLAIM_STATUSES.approved, session }
    },
  }
}
