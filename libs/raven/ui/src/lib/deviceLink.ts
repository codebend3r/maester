import {
  AUTH_CONFIG_STATES,
  type AuthConfig,
  DEVICE_CLAIM_STATUSES,
  type DeviceClaim,
  type DeviceSession,
  type DeviceSignIn,
  type FetchLike,
  type ReadyAuthConfig,
  createDeviceSignInClient,
  deviceLinkUrl,
  shownDeviceCode,
  spokenDeviceCode,
} from '@raven/core'

// What a sign-in screen shows of signing in by code: a code to scan, or one that ran out.
export const DEVICE_LINK_STATES = { ready: 'ready', expired: 'expired' } as const

// The code a sign-in screen shows; a screen with none to show holds null.
export type DeviceLink =
  | {
      kind: typeof DEVICE_LINK_STATES.ready
      // The code as it is read off the screen, `BCDF-GHJK`.
      code: string
      // What the QR code holds: the approve page with the code filled in.
      url: string
      // The approve page as a viewer types it, with no scheme: `raven.example/link`.
      address: string
    }
  | { kind: typeof DEVICE_LINK_STATES.expired }

// What each app's panel for a code is handed, Raven's and Wren's alike.
export type ScanPanelProps = {
  link: DeviceLink
  // Asks for a new code once the last ran out.
  onRenew: () => void
}

// What a code to scan asks of the viewer, naming the device the phone approves.
export const scanNoteFor = (device: string): string =>
  `Point your phone's camera at the code, then approve this ${device}. No typing.`

// Sign-in's code to scan, in the words every app says it in.
export const DEVICE_SCAN_COPY = {
  title: 'Scan to sign in',
  note: scanNoteFor('TV'),
  // What the QR code is called aloud.
  qrLabel: 'QR code that opens the approve page on your phone',
  orOpen: (address: string) => `Or open ${address} and enter`,
  // The code aloud, a letter at a time.
  codeLabel: (code: string) => `Code ${spokenDeviceCode(code)}`,
  expired: 'That code ran out.',
  renew: 'Show a new code',
} as const

/**
 * How many codes a screen left open shows, one after another, before it stops asking: half an
 * hour of them, so a screen left on sign-in does not ask the database all night.
 */
const CODES_PER_WATCH = 3

/**
 * How often, and how many times in all, a screen that got no code asks for one again: half an
 * hour of it, for a TV whose app opens before its network does.
 */
const RETRY_MS = 10_000
const RETRIES_PER_WATCH = 180

const SCHEME = /^https?:\/\//

// A started sign-in, where its code is approved, and the ask whether it has been.
export type OpenedDeviceSignIn = DeviceSignIn & {
  webUrl: string
  // Asks whether the code was approved; null for an ask that got no answer.
  claim: () => Promise<DeviceClaim | null>
}

type WatchDeviceSignInProps = {
  // Starts a sign-in; null where the server offers none, so the screen shows no code.
  open: () => Promise<OpenedDeviceSignIn | null>
  wait: (ms: number) => Promise<void>
  now: () => number
  // True once the screen has gone, so nothing more is asked or said.
  isStopped: () => boolean
  // The code to show now, or null where the server offers none.
  onLink: (link: DeviceLink | null) => void
}

// An opened sign-in to keep asking about, and the moment its code runs out.
type AskProps = { opened: OpenedDeviceSignIn; until: number }

// What a watch has left: codes to show, and asks for one that did not come.
type ShowProps = { codesLeft: number; retriesLeft: number }

/**
 * Shows a code and asks until it is approved, answering the approver's session. A code that ran
 * out or was spent is followed by a new one, `CODES_PER_WATCH` in all, and then the screen is
 * told the code expired, for the viewer to ask again. No code to show is asked for again every
 * `RETRY_MS`, `RETRIES_PER_WATCH` in all. Null when it stopped or no code ever came.
 */
export const watchDeviceSignIn = ({
  open,
  wait,
  now,
  isStopped,
  onLink,
}: WatchDeviceSignInProps): Promise<DeviceSession | null> => {
  const ask = async ({ opened, until }: AskProps): Promise<DeviceSession | null> => {
    await wait(opened.pollMs)
    if (isStopped() || now() >= until) return null
    const answer = await opened.claim()
    if (isStopped() || answer?.status === DEVICE_CLAIM_STATUSES.gone) return null
    if (answer?.status === DEVICE_CLAIM_STATUSES.approved) return answer.session
    return ask({ opened, until })
  }

  const show = async ({ codesLeft, retriesLeft }: ShowProps): Promise<DeviceSession | null> => {
    if (codesLeft === 0) {
      onLink({ kind: DEVICE_LINK_STATES.expired })
      return null
    }
    const opened = await open()
    if (isStopped()) return null
    if (opened === null) {
      onLink(null)
      if (retriesLeft === 0) return null
      await wait(RETRY_MS)
      return isStopped() ? null : show({ codesLeft, retriesLeft: retriesLeft - 1 })
    }
    onLink({
      kind: DEVICE_LINK_STATES.ready,
      code: shownDeviceCode(opened.userCode),
      url: deviceLinkUrl({ webUrl: opened.webUrl, code: opened.userCode }),
      address: deviceLinkUrl({ webUrl: opened.webUrl }).replace(SCHEME, ''),
    })
    const session = await ask({ opened, until: now() + opened.expiresInMs })
    if (session !== null || isStopped()) return session
    return show({ codesLeft: codesLeft - 1, retriesLeft })
  }

  return show({ codesLeft: CODES_PER_WATCH, retriesLeft: RETRIES_PER_WATCH })
}

// Whose web app a code opens, so the phone that scans it sees the app being signed in to.
export const LINK_SITES = { raven: 'raven', wren: 'wren' } as const
export type LinkSite = (typeof LINK_SITES)[keyof typeof LINK_SITES]

// Each app's approve page's web address: Wren's is Raven's where the server names none.
const WEB_URLS = {
  [LINK_SITES.raven]: (config) => config.webUrl,
  [LINK_SITES.wren]: (config) => config.wrenWebUrl ?? config.webUrl,
} as const satisfies Record<LinkSite, (config: ReadyAuthConfig) => string>

type OpenDeviceSignInForProps = {
  // The server's auth config; null, or one with accounts not ready, offers no code.
  config: AuthConfig | null
  // Whose web app the code opens on the phone that scans it.
  site: LinkSite
  // What the approver is shown, as "Wren on your Mac".
  deviceName: string
  fetch: FetchLike
}

/**
 * `watchDeviceSignIn`'s `open` against the server's Supabase project: the sign-in it starts asks
 * about its code through the client that started it. Null where the server offers no code.
 */
export const openDeviceSignInFor = async ({
  config,
  site,
  deviceName,
  fetch,
}: OpenDeviceSignInForProps): Promise<OpenedDeviceSignIn | null> => {
  if (config === null || config.state !== AUTH_CONFIG_STATES.ready) return null
  const client = createDeviceSignInClient({
    supabaseUrl: config.supabaseUrl,
    publishableKey: config.publishableKey,
    fetch,
  })
  const started = await client.start({ deviceName })
  if (started === null) return null
  return {
    ...started,
    webUrl: WEB_URLS[site](config),
    claim: () => client.claim({ deviceCode: started.deviceCode }),
  }
}
