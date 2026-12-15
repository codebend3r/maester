import {
  DATE_FORMATS,
  type DateFormat,
  MEMBER_STATUSES,
  RESET_NOTICES,
  VIDEO_QUALITIES,
  type VideoQuality,
} from '@raven/core'
import { EQ_PRESET_NAMES, LEVELLING_MODES, VISUALIZERS, VISUALIZER_COPY } from '@raven/core'
import {
  MUSIC_QUALITIES,
  REQUESTS_COPY,
  VIDEO_QUALITY_NAMES,
  type RangeHintProps,
  playbackPrefsCopy,
} from '@raven/ui/headless'

// What a quality under the highest means for a file larger than it.
const heldTo = (name: string) =>
  `Up to ${name}. A larger video is converted down when the server can.`

export const SETTINGS_COPY = {
  resetToDefaults: 'Reset to defaults',
  resetConfirm: 'Every setting goes back to its default.',
  resetAll: 'Reset all',
  resetDone: 'Every setting is back to its default.',
  resetFailed: 'Could not reset: ',
  thisApp: 'This app',
  thisBrowser: 'This browser',
  ...playbackPrefsCopy({ press: 'click' }),
  videoQuality: 'Video quality',
  videoQualityHints: {
    [VIDEO_QUALITIES.highest]: 'Every video plays at the best quality it has.',
    [VIDEO_QUALITIES.p2160]: heldTo(VIDEO_QUALITY_NAMES[VIDEO_QUALITIES.p2160]),
    [VIDEO_QUALITIES.p1440]: heldTo(VIDEO_QUALITY_NAMES[VIDEO_QUALITIES.p1440]),
    [VIDEO_QUALITIES.p1080]: heldTo(VIDEO_QUALITY_NAMES[VIDEO_QUALITIES.p1080]),
    [VIDEO_QUALITIES.p720]: heldTo(VIDEO_QUALITY_NAMES[VIDEO_QUALITIES.p720]),
    [VIDEO_QUALITIES.p480]: heldTo(VIDEO_QUALITY_NAMES[VIDEO_QUALITIES.p480]),
  } as const satisfies Record<VideoQuality, string>,
  openInRaven: 'Open videos in Raven',
  openInRavenHint:
    "Offers Raven for videos this browser cannot play, in the player's settings, and Download to Raven on a title's page. Turn it on only where Raven is installed.",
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
  markers: 'Intros and credits',
  detectMarkers: 'Find intros and credits',
  detectMarkersHint:
    "Listens to each season in the background for the intro and end theme its episodes share, and looks for each film's credits crawl, so players offer Skip intro and count down to what is next from the credits. It waits while a video is converted for someone watching. Chapters named Opening, End Credits or the like count either way.",
  display: 'Display',
  displayHint: 'How pages look, for every viewer.',
  movieTitles: 'Movie titles',
  dates: {
    heading: 'Dates',
    help: 'How dates are written, on album cards and wherever else a date is short. Your choice follows your account to every app.',
    format: 'Date format',
    hints: {
      [DATE_FORMATS.monthFirst]: 'The month before the day.',
      [DATE_FORMATS.dayFirst]: 'The day before the month.',
    } as const satisfies Record<DateFormat, string>,
    failed: (message: string) => `Could not save your date format: ${message}`,
  },
  server: {
    heading: 'Servers',
    help: 'Where this app finds its media. The server in use gives every library, picture and stream; your servers follow your account to every device, and the libraries the owner pins show on every one.',
    list: 'Your servers',
    home: 'Home',
    inUse: 'In use',
    needsHttps: 'Needs an https address: this page cannot reach an http server.',
    use: 'Use',
    switchToName: (name: string) => `Use ${name}`,
    rename: 'Rename',
    renameName: (name: string) => `Rename ${name}`,
    newName: 'New name',
    save: 'Save',
    remove: 'Remove',
    removeName: (name: string) => `Remove ${name}`,
    badName: 'A name needs 1 to 80 characters, with no hidden ones.',
    add: 'Add server',
    adding: 'Checking',
    address: 'Server address',
    addressHint: 'Its https address, as https://raven.example.com:8443.',
    signInToAdd: 'Sign in to keep more servers on your account.',
    showPinServers: 'Show the server on pinned libraries',
    showPinServersHint:
      'While you keep more than one server, each pinned library names its server under it. The Libraries page always names it.',
    failed: (message: string) => `That did not work: ${message}`,
    problems: {
      address:
        'That is not a server address. Type its http or https address, with its port if it has one.',
      needsHttps:
        'This page is served over https, so it can only reach a server at an https address.',
      listed: 'That server is already on your list.',
      full: 'Your list is full. Remove a server first.',
      unreachable:
        'That server did not answer. Check the address, and that the server lets this page in (its RAVEN_WEB_ORIGINS).',
      tooOld: 'That server is too old to switch to. Update it first.',
    },
  },
  captions: {
    heading: 'Subtitles',
    help: 'How subtitles look on this device, on every video. Each device keeps its own.',
    size: 'Subtitle size',
    colour: 'Subtitle colour',
    sizeHints: {
      small: 'For a screen close to you.',
      medium: 'The size subtitles start at.',
      large: 'Easier to read from the sofa.',
      largest: 'For a screen across the room.',
    },
    colourHints: {
      white: 'The colour subtitles start in.',
      yellow: 'Stands apart from white text that is part of the picture.',
      cyan: 'A cool tone that stays clear on warm scenes.',
      green: 'A soft tone that is easy on the eyes in the dark.',
    },
  },
  sound: {
    heading: 'Music',
    quality: 'Music quality',
    levelling: 'Volume levelling',
    crossfade: 'Crossfade',
    crossfadeFor: (seconds: number) => (seconds === 0 ? 'Off' : `${seconds} seconds`),
    crossfadeHint:
      'How long the end of one track plays over the start of the next. Off, each track ends before the next begins.',
    crossfadeLater: "Crossfade plays in the browser and in Wren; Raven's player joins it later.",
    equalizer: 'Equalizer',
    bands: 'Equalizer bands',
    band: (hz: number) => (hz >= 1000 ? `${hz / 1000} kHz` : `${hz} Hz`),
    gain: (db: number) => (db > 0 ? `+${db} dB` : `${db} dB`),
  },
  scrobbling: {
    heading: 'Scrobbling',
    help: 'Sends what this account listens to, once half a track or four minutes has played, to the services linked here. Audiobooks are never sent.',
    reading: 'Reading the scrobbling services',
    linkedAs: (username: string) => `Linked as ${username}`,
    unlink: 'Unlink',
    unlinkService: (service: string) => `Unlink ${service}`,
    unlinkFailed: 'Could not unlink: ',
    listenBrainz: 'ListenBrainz',
    listenBrainzHint: 'Paste the user token from your ListenBrainz settings page.',
    token: 'User token',
    link: 'Link',
    linking: 'Linking',
    linkFailed: 'Could not link: ',
    lastFm: 'Last.fm',
    lastFmHint: 'Signs in on Last.fm, which brings you back here.',
    connect: 'Connect',
    connecting: 'Connecting',
    connectFailed: 'Could not connect: ',
    finishInBrowser:
      'Finish signing in to Last.fm in your browser. This page updates when you come back.',
    notSetUp: (service: string) => `${service} isn't set up on this server`,
    linked: 'Last.fm is linked.',
    failed: 'Last.fm could not be linked. Try again.',
  },
  section: {
    saveFailed: 'Could not save: ',
    reading: 'Reading the settings',
  },
  account: {
    help: 'The account this browser is signed in to.',
    email: 'Email',
    access: 'Access',
    signOutFailed: 'Could not sign out: ',
    signInTv: 'Sign in a TV',
  },
  advanced: {
    heading: 'Advanced',
    help: 'For this browser only.',
    linger: "Hide the player's controls after",
    lingerHint: ({ min, max }: RangeHintProps) =>
      `How long the controls and the cursor stay over the video once the mouse, the keys and clicks go quiet, from ${min} to ${max} seconds.`,
  },
  adminLock: {
    heading: 'Admin',
    help: "On in every browser until the admin password is entered there. While it is on, raven can be watched but not managed: no library is added, edited, scanned or matched, no match, metadata or image is changed, the settings above stay as they are, and no video is deleted or has its file's path shown. Locked libraries are hidden altogether, so nothing asks for their PIN.",
    reading: 'Reading the admin lock',
    label: 'Admin lock',
    password: 'Admin password',
    turnOff: 'Turn off',
    second: 'second',
    seconds: 'seconds',
    onHint: 'Turning it off asks for the admin password.',
    unavailableSet: 'Set',
    unavailableEnvVar: 'ADMIN_PASSWORD',
    unavailableIn: "in raven's",
    unavailableTurnOff: 'to turn it off.',
    turnsOnIn: 'Turns on in',
    turnsOnUntil: '. Until then, turning it off needs no password.',
    offHint:
      'Off in this browser until it is turned back on, through refreshes, restarts and redeploys. Turned on, it waits a moment first, so a slip costs no password.',
  },
  tabs: {
    label: 'Settings',
    playback: 'Playback',
    subtitles: 'Subtitles',
    audio: 'Audio',
    servers: 'Servers',
    account: 'Account',
    thisApp: 'This app',
    downloads: 'Downloads',
    advanced: 'Advanced',
    requests: 'Requests',
  },
  requests: {
    ...REQUESTS_COPY,
    table: 'Your requests',
    columns: {
      title: 'Title',
      kind: 'Kind',
      requested: 'Requested',
      status: 'Status',
    },
  },
  users: {
    heading: 'Users',
    help: 'Who may use this raven. Each new account waits here until you approve it.',
    changeFailed: 'Could not change access: ',
    reading: 'Reading the accounts',
    tabs: 'Accounts',
    owner: 'Owner',
  },
} as const

// The equalizer's cards: each preset, and Custom, which the equalizer is once a band is moved by hand.
export const EQ_CHOICE_NAMES = { ...EQ_PRESET_NAMES, custom: 'custom' } as const

// The words of Sound's choices: the music quality, levelling, the equalizer's presets and the cover's equalizers.
export const SOUND_CHOICES_COPY = {
  qualities: {
    [MUSIC_QUALITIES.original]: {
      label: 'Original',
      hint: 'The file as it is, lossless where it was ripped so.',
    },
    [MUSIC_QUALITIES.low]: {
      label: `${MUSIC_QUALITIES.low} kbps`,
      hint: 'AAC at its smallest, for a slow or metered network.',
    },
    [MUSIC_QUALITIES.standard]: {
      label: `${MUSIC_QUALITIES.standard} kbps`,
      hint: 'AAC that few ears tell from the file.',
    },
    [MUSIC_QUALITIES.high]: {
      label: `${MUSIC_QUALITIES.high} kbps`,
      hint: 'AAC at its best.',
    },
  },

  levelling: {
    [LEVELLING_MODES.off]: {
      label: 'Off',
      hint: 'Every track plays as loud as it was mastered.',
    },
    [LEVELLING_MODES.track]: {
      label: 'Track',
      hint: 'Every track is brought to the same loudness, for a shuffle or a playlist.',
    },
    [LEVELLING_MODES.album]: {
      label: 'Album',
      hint: 'Every album is brought to the same loudness, its quiet and loud songs kept as they were.',
    },
  },
  presets: {
    [EQ_PRESET_NAMES.flat]: { label: 'Flat', hint: 'Every band as it was recorded.' },
    [EQ_PRESET_NAMES.bassBoost]: { label: 'Bass boost', hint: 'Lifts the lows.' },
    [EQ_PRESET_NAMES.trebleBoost]: { label: 'Treble boost', hint: 'Lifts the highs.' },
    [EQ_PRESET_NAMES.vocal]: { label: 'Vocal', hint: 'Brings voices forward.' },
    [EQ_PRESET_NAMES.loudness]: {
      label: 'Loudness',
      hint: 'Lifts the lows and the highs, for listening quietly.',
    },
    [EQ_CHOICE_NAMES.custom]: { label: 'Custom', hint: 'The bands as set by hand below.' },
  },
  visualizers: {
    [VISUALIZERS.rounded]: {
      label: VISUALIZER_COPY.labels[VISUALIZERS.rounded],
      hint: '16 rounded bars.',
    },
    [VISUALIZERS.mirrored]: {
      label: VISUALIZER_COPY.labels[VISUALIZERS.mirrored],
      hint: '28 thin bars, mirrored about a centre line.',
    },
    [VISUALIZERS.led]: {
      label: VISUALIZER_COPY.labels[VISUALIZERS.led],
      hint: '12 columns of lit blocks, green to amber to red.',
    },
    [VISUALIZERS.peakHold]: {
      label: VISUALIZER_COPY.labels[VISUALIZERS.peakHold],
      hint: '14 bars, each under a cap that marks its last high point.',
    },
    [VISUALIZERS.skyline]: {
      label: VISUALIZER_COPY.labels[VISUALIZERS.skyline],
      hint: '45 columns with no gaps, as one silhouette.',
    },
  },
} as const

// What each tab of Accounts says when it lists no one.
export const USERS_NOBODY_COPY = {
  [MEMBER_STATUSES.pending]: 'No one is waiting for approval.',
  [MEMBER_STATUSES.approved]: 'No one is approved yet.',
  [MEMBER_STATUSES.revoked]: 'No one has been removed.',
  [MEMBER_STATUSES.suspended]: 'No one is suspended.',
} as const

// What Accounts' actions say, and how a screen reader names each among many rows.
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

// What Accounts says once a password reset was asked for an account, by what it came to.
export const USERS_RESET_COPY = {
  [RESET_NOTICES.sent]: (email: string) =>
    `A link to choose a new password is on its way to ${email}.`,
  [RESET_NOTICES.rateLimited]: (email: string) =>
    `${email} was sent an email a moment ago. Wait a minute before sending another.`,
  [RESET_NOTICES.unreachable]: (email: string) =>
    `Could not send ${email} a password reset. Check your connection and try again.`,
} as const
