import {
  DIRECT_PLAYS,
  ENCODER_KINDS,
  HW_ACCELS,
  MAX_HEIGHTS,
  MEMBER_STATUSES,
  QUALITIES,
  REACHABILITY_PROBLEMS,
  REMOTE_ACCESS_STATES,
  RESET_NOTICES,
  type ReachabilityProblem,
  type RemoteAccessStatus,
  TITLE_DISPLAYS,
  TRANSCODINGS,
} from '@raven/core'

type MemberStatus = (typeof MEMBER_STATUSES)[keyof typeof MEMBER_STATUSES]

type CouldNotProps = { verb: string; message: string }

// The owner's settings' words every host says the same: the heading and the running scans.
export const ADMIN_SHARED_COPY = {
  heading: 'Admin',
  scans: 'Library scans',
  stop: 'Cancel all running scans',
  ratings: 'Updating ratings',
} as const

// The server's playback and display settings, in the same words on every host.
export const SERVER_SETTINGS_COPY = {
  resetToDefaults: 'Reset to defaults',
  resetConfirm: 'Every setting goes back to its default.',
  resetAll: 'Reset all',
  resetDone: 'Every setting is back to its default.',
  resetFailed: 'Could not reset: ',
  playback: 'Playback',
  playbackHint:
    'How the server plays video, for every viewer. A change takes effect on the next play.',
  directPlay: 'Play the original file',
  transcoding: 'Server conversion',
  maxHeight: 'Transcode size',
  quality: 'Transcode quality',
  hwAccel: 'Hardware acceleration',
  encodesWith: (encoder: string) => `Transcodes encode with ${encoder} right now.`,
  tonemap: 'Tone map HDR to SDR on a transcode',
  tonemapHint: 'Colours are mapped for an SDR screen; off, HDR goes out as it is and looks flat.',
  tonemapUnavailable: 'This ffmpeg cannot tone map, so HDR goes out as it is whatever this says.',
  detectMarkers: 'Find intros and credits',
  display: 'Display',
  displayHint: 'How pages look, for every viewer.',
  movieTitles: 'Movie titles',
} as const

// What each value of a server playback or display setting is called.
export const ADMIN_CHOICE_LABELS = {
  titles: {
    [TITLE_DISPLAYS.logo]: 'Logo',
    [TITLE_DISPLAYS.text]: 'Text',
  },
  directPlay: {
    [DIRECT_PLAYS.auto]: 'When the browser can',
    [DIRECT_PLAYS.force]: 'Always',
  },
  transcoding: {
    [TRANSCODINGS.on]: 'Remux and transcode',
    [TRANSCODINGS.remuxOnly]: 'Remux only',
    [TRANSCODINGS.off]: 'Off',
  },
  maxHeight: {
    [MAX_HEIGHTS.uhd]: '4K',
    [MAX_HEIGHTS.fullHd]: '1080p',
    [MAX_HEIGHTS.hd]: '720p',
  },
  quality: {
    [QUALITIES.low]: 'Low',
    [QUALITIES.medium]: 'Medium',
    [QUALITIES.high]: 'High',
  },
  hwAccel: {
    [HW_ACCELS.auto]: 'Auto',
    [HW_ACCELS.none]: 'CPU only',
    [HW_ACCELS.vaapi]: 'VAAPI',
    [HW_ACCELS.videotoolbox]: 'VideoToolbox',
  },
} as const

// What each encoder the server can transcode with is called.
export const ENCODER_NAMES = {
  [ENCODER_KINDS.software]: 'libx264 on the CPU',
  [ENCODER_KINDS.vaapi]: 'VAAPI',
  [ENCODER_KINDS.videotoolbox]: 'VideoToolbox',
} as const

// What each access status is called, in the words a person reads.
export const MEMBER_STATUS_NAMES = {
  [MEMBER_STATUSES.pending]: 'Pending',
  [MEMBER_STATUSES.approved]: 'Approved',
  [MEMBER_STATUSES.revoked]: 'Removed',
  [MEMBER_STATUSES.suspended]: 'Suspended',
} as const satisfies Record<MemberStatus, string>

// What each of the Users lists says when nobody is in it.
export const USERS_NOBODY_COPY = {
  [MEMBER_STATUSES.pending]: 'No one is waiting for approval.',
  [MEMBER_STATUSES.approved]: 'No one is approved yet.',
  [MEMBER_STATUSES.revoked]: 'No one has been removed.',
  [MEMBER_STATUSES.suspended]: 'No one is suspended.',
} as const satisfies Record<MemberStatus, string>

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

// What a password reset asked for an account came to, where every host says it the same.
export const RESET_NOTICE_COPY = {
  [RESET_NOTICES.rateLimited]: (email: string) =>
    `${email} was sent an email a moment ago. Wait a minute before sending another.`,
  [RESET_NOTICES.unreachable]: (email: string) =>
    `Could not send ${email} a password reset. Check your connection and try again.`,
} as const

// Remote Access's words every host shows the same.
export const REMOTE_ACCESS_SHARED_COPY = {
  heading: 'Remote Access',
  privateLabel: 'Private',
  publicLabel: 'Public',
  unknownAddress: 'Not known yet',
  noPort: 'No port',
  original: 'Original (No limit)',
} as const

// The status line: what the outside check found, or why it could not look.
export const REMOTE_ACCESS_STATUS_COPY = {
  [REMOTE_ACCESS_STATES.disabled]: 'Remote access is off.',
  [REMOTE_ACCESS_STATES.unconfigured]:
    'Enter a public hostname and port to reach Raven outside your network.',
  [REMOTE_ACCESS_STATES.unchecked]:
    'Raven cannot check from outside your network: set RAVEN_WEB_URL and RAVEN_PROXY_SECRET on the server.',
  [REMOTE_ACCESS_STATES.reachable]: 'Fully accessible outside your network',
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
