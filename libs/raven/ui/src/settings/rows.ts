import {
  LIBRARY_WORK_KINDS,
  SCROBBLE_SERVICES,
  type ScrobbleService,
  USERNAME_RULES,
} from '@raven/core'

/**
 * The words of every setting, the same on every Raven app: each group's heading, each row's
 * name and at most one short sentence under it. What a single choice means is said in its
 * picker (`choices.ts`), never here.
 */
export const SETTING_ROWS = {
  profile: {
    heading: 'Profile',
    picture: 'Picture',
    username: 'Username',
    usernameHint: `${USERNAME_RULES.minLength} to ${USERNAME_RULES.maxLength} letters, digits, dots, dashes or underscores.`,
    elsewhere: 'Change your picture and username on a phone or the web.',
    owner: 'Owner',
  },
  scrobbling: {
    heading: 'Scrobbling',
    note: 'Sends finished tracks to the services you link. Audiobooks are never sent.',
    services: {
      [SCROBBLE_SERVICES.listenBrainz]: 'ListenBrainz',
      [SCROBBLE_SERVICES.lastFm]: 'Last.fm',
    } as const satisfies Record<ScrobbleService, string>,
    linkedAs: (username: string) => `Linked as ${username}`,
    notLinked: 'Not linked',
    notSetUp: 'Not set up on this server',
    link: 'Link',
    unlink: 'Unlink',
  },
  signIn: {
    heading: 'Sign-in',
    signInTv: 'Sign in a TV',
    signInTvHint: 'Approve the code your TV is showing.',
    enterCode: 'Enter code',
    signOut: 'Sign out',
    signOutHint: 'Only on this device.',
    signOutTvHint: 'This TV goes back to the sign-in screen.',
  },
  theme: {
    heading: 'Theme',
    mode: 'Theme mode',
    modeHint: 'Match device switches as it goes light or dark.',
    light: 'When light',
    dark: 'When dark',
    one: 'Theme',
  },
  dates: { heading: 'Dates', format: 'Date format' },
  cards: {
    heading: 'Cards',
    shared: 'One card size everywhere',
    sharedHint: 'Off, each library remembers its own.',
  },
  quality: {
    heading: 'Quality',
    video: 'Video quality',
    videoHint: 'Larger files are converted down when the server can.',
    away: 'Away from home',
    awayHint: 'The largest picture sent over the internet.',
    original: 'Try the original file first',
    originalHint: 'The server converts it only if this device refuses it.',
    conversion: 'Allow conversion',
    conversionHint: "Off, files this device can't play won't play here.",
  },
  upNext: {
    heading: 'Up next',
    autoplay: 'Autoplay',
    autoplayHint: 'Plays what is next when the countdown ends.',
    countdown: 'Countdown',
    countdownHint: 'How long before the end the up next card shows.',
    skipIntros: 'Skip intros automatically',
    skipIntrosHint: 'Once per episode, with a moment to undo.',
    secondsFor: (seconds: number) => `${seconds} seconds`,
  },
  player: {
    heading: 'Player',
    linger: 'Hide controls after',
    lingerHint: 'Counts from your last move or press.',
    openInRaven: 'Open videos in Raven',
    openInRavenHint: "For videos this browser can't play. Needs Raven installed.",
  },
  subtitles: {
    heading: 'Subtitle style',
    note: 'Used for every video on this device.',
    size: 'Size',
    colour: 'Colour',
    preview: 'This is how your subtitles look.',
  },
  music: {
    heading: 'Music',
    quality: 'Music quality',
    levelling: 'Volume levelling',
    crossfade: 'Crossfade',
    crossfadeHint: 'Overlaps the end of one track with the next.',
    crossfadeFor: (seconds: number) => (seconds === 0 ? 'Off' : `${seconds} seconds`),
  },
  nowPlaying: {
    heading: 'Now Playing',
    cover: 'Cover equalizer',
    coverHint: 'The bars drawn over the cover.',
  },
  storage: {
    heading: 'Storage',
    used: (size: string) => `${size} used`,
    free: (size: string) => `${size} free`,
    deleteAll: 'Delete all downloads',
    deleteAllFrees: (size: string) => `Frees ${size}. Asks first.`,
    nothing: 'Nothing is downloaded.',
    deleteAllShort: 'Delete all',
  },
  servers: {
    heading: 'Your servers',
    add: 'Add a server',
    addHint: 'By its https address.',
    addShort: 'Add server',
    inUse: 'In use',
    use: 'Use',
  },
  pins: {
    heading: 'Pinned libraries',
    showServers: 'Show server names',
    showServersHint: 'Under each pinned library in the menu.',
    // What a TV's row opens, and the way off the list from there.
    move: 'Move',
    unpin: 'Unpin',
  },
  requests: {
    heading: 'Your requests',
  },
  about: {
    heading: 'Raven',
    version: 'Version',
    shortcuts: 'Keyboard shortcuts',
  },
  conversion: {
    heading: 'Conversion',
    note: 'Applies from the next play.',
    original: 'Send the original file',
    originalHint: 'The server converts it otherwise.',
    server: 'Server conversion',
    serverHint: 'Repackages video, and re-encodes it when needed.',
    size: 'Largest size',
    quality: 'Quality',
    hardware: 'Hardware acceleration',
    encodesWith: (encoder: string) => `Encoding with ${encoder} right now.`,
    hdr: 'Convert HDR for SDR screens',
    hdrHint: 'Off, HDR looks flat on an SDR screen.',
    hdrUnavailable: "This server can't convert HDR, so it is sent as it is.",
  },
  defaults: {
    heading: 'Defaults',
    reset: 'Reset server settings',
    resetHint: 'Puts Streaming and Library back to their defaults.',
    resetShort: 'Reset',
    atDefaults: 'Everything is at its default.',
  },
  titles: {
    heading: 'Titles and markers',
    display: 'Movie and show titles',
    displayHint: "Logo uses TMDB's art where there is some.",
    markers: 'Find intros and credits',
    markersHint: 'Listens to new episodes in the background, so players can offer Skip intro.',
  },
  scans: {
    heading: 'Scans',
    note: 'Start a scan from a library on the Libraries page.',
    none: 'No scan is running.',
    running: 'Running scans',
    cancelAll: 'Cancel all',
    elsewhere: 'Start a scan in Raven on a phone, the web or a computer.',
    // What runs over a library, as its row's value.
    working: {
      [LIBRARY_WORK_KINDS.quickScan]: 'Quick scan running',
      [LIBRARY_WORK_KINDS.fullScan]: 'Full scan running',
      [LIBRARY_WORK_KINDS.ratings]: 'Updating ratings',
    },
    // How many run, as the phone's list says it beside Library.
    countRunning: (count: number) => `${count} ${count === 1 ? 'scan' : 'scans'} running`,
  },
  remoteStatus: {
    heading: 'Status',
    home: 'On your network',
    outside: 'From outside',
    checkAgain: 'Check again',
    checkedAt: (time: string) => `Checked at ${time}.`,
    // Where it stands in a word, as the phone's list says it beside Remote access.
    short: {
      off: 'Off',
      notSetUp: 'Not set up',
      checking: 'Checking',
      reachable: 'Reachable',
      unreachable: 'Not reachable',
    },
  },
  remoteConnection: {
    heading: 'Connection',
    enable: 'Remote access',
    enableHint: 'Lets every app reach this server away from home.',
    hostname: 'Public hostname',
    hostnameHint: 'The name your certificate is for, not an IP address.',
    publicPort: 'Public port',
    publicPortHint: 'The port your router forwards.',
    privatePort: 'Private port',
    privatePortHint: 'Only when it differs from the public one.',
    elsewhere: 'Change these in Raven on a phone, the web or a computer.',
  },
  bandwidth: {
    heading: 'Bandwidth',
    upload: 'Upload speed (Mbps)',
    limit: 'Stream limit',
    limitHint: 'Larger files are converted down away from home.',
    apply: 'Apply and check',
  },
  users: {
    waiting: 'Waiting for approval',
    approved: 'Approved',
    noAccess: 'No access',
    suspended: 'Suspended',
    removed: 'Removed',
    owner: 'Owner',
    manage: 'Manage',
    suspend: 'Suspend',
    // How many wait, as the phone's list says it beside Users.
    countWaiting: (count: number) => `${count} waiting`,
    suspendAsk: (email: string) => `Suspend ${email}?`,
    suspendHint: 'They can still sign in, but watch nothing until you restore their access.',
    removeAsk: (email: string) => `Remove access for ${email}?`,
    removeHint: 'They can no longer use this server. You can approve them again later.',
    restoreAsk: (email: string) => `Restore access for ${email}?`,
    restoreHint: 'They can watch everything on this server again.',
  },
} as const

type StandingProps = { username: string | null; email: string; isOwner: boolean }

/**
 * The line under an account's name: its address, unless the name over it is that address for want
 * of a username, and whether the server is theirs. Empty when there is nothing more to say.
 */
export const profileStandingOf = ({ username, email, isOwner }: StandingProps): string =>
  [username === null ? null : email, isOwner ? SETTING_ROWS.profile.owner : null]
    .filter((part) => part !== null)
    .join(' · ')
