import {
  ENCODER_KINDS,
  REACHABILITY_PROBLEMS,
  REMOTE_ACCESS_STATES,
  type ReachabilityProblem,
  type RemoteAccessStatus,
} from '@raven/core'

type CouldNotProps = { verb: string; message: string }

// What each encoder the server can transcode with is called.
export const ENCODER_NAMES = {
  [ENCODER_KINDS.software]: 'libx264 on the CPU',
  [ENCODER_KINDS.vaapi]: 'VAAPI',
  [ENCODER_KINDS.videotoolbox]: 'VideoToolbox',
} as const

// The owner's actions on an account, each with its name aloud for the account it acts on.
export const USERS_ACTION_COPY = {
  approve: 'Approve',
  approveFor: (email: string) => `Approve ${email}`,
  remove: 'Remove access',
  removeFor: (email: string) => `Remove access for ${email}`,
  restore: 'Restore access',
  restoreFor: (email: string) => `Restore access for ${email}`,
  reset: 'Send password reset',
  resetFor: (email: string) => `Send a password reset email to ${email}`,
} as const

// Remote Access's words every host shows the same.
export const REMOTE_ACCESS_SHARED_COPY = {
  unknownAddress: 'Not known yet',
  original: 'Original (No limit)',
  notForwarded:
    "Raven cannot see the addresses of viewers away from home, so it cannot tell them apart or from home. Add an X-Forwarded-For header to the reverse proxy rule, and name the proxy's address in RAVEN_TRUSTED_PROXIES.",
} as const

// The status line: what the outside check found, or why it could not look.
export const REMOTE_ACCESS_STATUS_COPY = {
  [REMOTE_ACCESS_STATES.disabled]: 'Remote access is off.',
  [REMOTE_ACCESS_STATES.unconfigured]:
    'Enter a public hostname and port to reach Raven outside your network.',
  [REMOTE_ACCESS_STATES.unchecked]:
    'Raven cannot check from outside your network: set RAVEN_WEB_URL and RAVEN_PROXY_SECRET on the server.',
  [REMOTE_ACCESS_STATES.reachable]: 'Reachable from outside',
  [REMOTE_ACCESS_STATES.unreachable]: 'Not reachable outside your network',
} as const satisfies Record<RemoteAccessStatus['state'], string>

// What went wrong, in words the owner can act on.
export const REACHABILITY_PROBLEM_COPY = {
  [REACHABILITY_PROBLEMS.dns]: 'The hostname does not resolve. Check the DDNS record.',
  [REACHABILITY_PROBLEMS.privateAddress]:
    'The hostname points at a private address, which the internet cannot reach. Point it at your public address.',
  [REACHABILITY_PROBLEMS.refused]:
    'The connection was refused. Check the port forward and that the reverse proxy listens on the private port.',
  [REACHABILITY_PROBLEMS.timeout]:
    'Nothing answered in time. Check the port forward and the firewall; behind CGNAT no forward can work.',
  [REACHABILITY_PROBLEMS.certificate]:
    'Something answered, but its certificate is not trusted for the hostname. Give the reverse proxy rule its certificate.',
  [REACHABILITY_PROBLEMS.notRaven]:
    'Something answered on that port, but not this Raven. Check where the port forward and the reverse proxy point.',
  [REACHABILITY_PROBLEMS.checkerFailed]:
    'The check from outside could not run. Try again in a moment.',
} as const satisfies Record<ReachabilityProblem, string>

// A library's long actions, in the same words on every host.
export const LIBRARY_ACTIONS_SHARED_COPY = {
  quickScan: 'Quick scan',
  fullScan: 'Full scan',
  scanMarkers: 'Scan intros and credits',
  mergeAlbums: 'Merge duplicate albums',
  rematchCovers: 'Rematch covers',
  updateRatings: 'Update ratings',
  matchAgain: 'Match again',
  cancel: (label: string) => `Cancel ${label.toLowerCase()}`,
  couldNot: ({ verb, message }: CouldNotProps) => `Could not ${verb}: ${message}`,
  markersQueued: 'Intro and credits scan queued.',
} as const
