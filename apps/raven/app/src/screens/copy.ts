import { REQUESTS_COPY as REQUESTS_PAGE_COPY, type UsernameProblem } from '@raven/core'
import {
  BINGE_SHARED_COPY,
  FAVOURITES_SHARED_COPY,
  LIBRARIES_SHARED_COPY,
  PIN_LIST_COPY,
  PROFILE_SHARED_COPY,
  REQUESTS_COPY,
  type RangeHintProps,
  SAGA_SHARED_COPY,
  playbackPrefsCopy,
} from '@raven/ui/headless'

import { LIBRARIES_ENTRY } from '@/layouts/copy'

export const HOME_COPY = {
  title: 'Home',
  loading: 'Gathering your libraries',
  bare: 'Nothing to show yet. Pin a library in its settings and its newest videos show here, and whatever you start watching waits at the top.',
  // A member pins nothing: the owner's pins choose everyone's rows.
  bareForMembers:
    'Nothing to show yet. The newest videos of the libraries the owner pins show here, and whatever you start watching waits at the top.',
} as const

// What the studios' screens say beside `STUDIOS_COPY`, the words every Raven shares.
export const STUDIO_COPY = {
  gathering: 'Gathering the studios',
  opening: 'Opening the studio',
  missing: 'This studio is not on the server.',
  count: { one: 'studio', many: 'studios' },
  // The direction's button, named for the order it is in.
  order: (order: string) => `Order: ${order}`,
} as const

// A person's page's own words; the rest are core's `PERSON_COPY`, the web's.
export const PERSON_SCREEN_COPY = {
  opening: 'Opening the page',
  missing: 'This person is not on the server.',
} as const

type ResumeFromProps = { at: string }

export const ITEM_COPY = {
  opening: 'Opening the title',
  missing: 'This title is not on the server.',
  play: 'Play',
  // "Play S01E02" for the episode a show or season plays next.
  playEpisode: (code: string) => `Play ${code}`,
  resumeFrom: ({ at }: ResumeFromProps) => `Resume from ${at}`,
  fromStart: 'Play from the beginning',
  rewatch: 'Rewatch',
  nextEpisode: 'Next episode',
  // "Next S01E03": the episode after this one in its show.
  nextCode: (code: string) => `Next ${code}`,
  playAll: 'Play all',
  shuffle: 'Shuffle',
  // A movie's or an episode's Watched: what pressing it does, then that it is.
  videoWatched: { mark: 'Mark watched', marked: 'Watched' },
  // A show's Watched, over every episode of every season.
  showWatched: { mark: 'Mark show watched', marked: 'Show watched' },
  // A season's Watched, over every episode in it.
  seasonWatched: { mark: 'Mark season watched', marked: 'Season watched' },
  favourite: 'Favourite',
  markBinging: 'Mark as binging',
  binging: 'Binging',
  // The captions under the status panel's marks, and the words beside their icons.
  watched: 'Watched',
  // How far through a video in progress is, in the Watched mark's place.
  watchedShare: (percent: number) => `${percent}%`,
  on: 'On',
  off: 'Off',
  // What a show's Binge says while four other shows fill the list.
  bingeLimit: 'You can binge up to four shows. Remove a show to make room for another.',
} as const

type FinishedEmptyProps = { name: string; percent: number }

// One of Requests' shelves on its own page, beside core's words for it.
export const UPCOMING_SHELF_COPY = {
  missing: 'Requests has no such list.',
  // What the filter's button says aloud: "Hide requested: Off".
  hideRequested: (isOn: boolean) =>
    `${REQUESTS_PAGE_COPY.shelfPage.hideRequested}: ${isOn ? ITEM_COPY.on : ITEM_COPY.off}`,
} as const

type NarrowedProps = { total: number; whole: string }

type MatchProps = { n: number; titles: string }

export const LIBRARY_COPY = {
  library: 'Library',
  opening: 'Opening the library',
  missing: 'This library is not on the server.',
  nothingInProgress: 'Nothing in progress here yet.',
  showPage: (page: string) => `Show ${page}`,
  gathering: {
    shows: 'Gathering the shows',
    videos: 'Gathering the videos',
    sagas: 'Gathering the sagas',
    favourites: 'Gathering the favourites',
    finished: 'Gathering what was finished',
  },
  sagas: 'Sagas',
  all: 'All',
  inProgressPage: 'In progress',
  favourites: 'Favourites',
  finishedPage: 'Finished',
  favourite: { one: 'favourite', many: 'favourites' },
  finished: { one: 'video finished', many: 'videos finished' },
  favouritesEmpty: (name: string) =>
    `No favourites in ${name} yet. Hold a video and choose Add to favourites, or press the heart on a show's page.`,
  finishedEmpty: ({ name, percent }: FinishedEmptyProps) =>
    `Nothing finished in ${name} yet. A video counts once playback gets ${percent}% of the way through, or when you mark it watched.`,
  saga: { one: 'saga', many: 'sagas' },
  sagasEmpty: (name: string) =>
    `No sagas in ${name} yet. One shows here once two movies or more from the same TMDB collection are in the library.`,
  sort: 'Sort',
  order: (direction: string) => `Order: ${direction}`,
  view: 'View',
  groupBy: 'Group by',
  // A grouping in the phone's View sheet, under the views: "Group by Genre".
  groupedBy: (grouping: string) => `Group by ${grouping}`,
  search: (library: string) => `Search ${library}`,
  videos: { one: 'video', many: 'videos' },
  shows: { one: 'show', many: 'shows' },
  inProgress: { one: 'video in progress', many: 'videos in progress' },
  // How much of a library its filters leave: "13 of 214 shows".
  narrowed: ({ total, whole }: NarrowedProps) => `${total} of ${whole}`,
  // What a filter's foot says of what is picked: "13 shows match", "1 show matches".
  match: ({ n, titles }: MatchProps) => `${titles} ${n === 1 ? 'matches' : 'match'}`,
  nothingFiltered: 'Nothing here matches the filters.',
  shuffle: 'Shuffle',
  shuffleLibrary: (library: string) => `Shuffle ${library}`,
  lock: 'Lock',
  lockLibrary: (library: string) => `Lock ${library} again: the PIN is asked for it the next time`,
} as const

// In progress's own orders, and the way each runs.
export const IN_PROGRESS_COPY = {
  sorts: { watched: 'Last watched', title: 'Title', left: 'Time left' },
  directions: {
    watched: { ascending: 'Oldest first', descending: 'Newest first' },
    title: { ascending: 'A to Z', descending: 'Z to A' },
    left: { ascending: 'Shortest first', descending: 'Longest first' },
  },
} as const

export const PLAYER_SCREEN_COPY = {
  opening: 'Opening the video',
  missing: 'This video is not on the server.',
} as const

export const SEARCH_COPY = {
  title: 'Search',
  label: 'Search every library',
  searching: 'Searching every library',
  // What the screen says when a search finds nothing, as the web's Home says it.
  nothingMatches: (query: string) => `Nothing in any library matches "${query}".`,
} as const

export const FAVOURITES_COPY = {
  ...FAVOURITES_SHARED_COPY,
  title: 'Favourites',
  count: { one: 'favourite', many: 'favourites' },
} as const

export const BINGE_PAGE_COPY = {
  ...BINGE_SHARED_COPY,
  none: 'You have no shows set to binge. Mark a show as binging on its page and it waits here.',
} as const

export const LIBRARIES_COPY = {
  title: LIBRARIES_ENTRY.label,
  gathering: 'Gathering the libraries',
  none: 'No libraries here yet. An admin adds them on the web.',
  showMore: (library: string) => `Show more of ${library}`,
  showLess: (library: string) => `Show less of ${library}`,
  // The Pin toggle, the web's: its words for the eye, and one name aloud whatever its state.
  ...LIBRARIES_SHARED_COPY,
  pinName: (library: string) => `Pin ${library}`,
} as const

export const SETTINGS_COPY = {
  title: 'Settings',
  account: 'Account',
  signedInAs: (email: string) => `Signed in as ${email}.`,
  signOut: 'Sign out',
  // Opens the screen that approves the code a TV shows, so it signs in as this account.
  signInTv: 'Sign in a TV',
  themeNote: 'How raven looks on this device.',
  playback: 'Playback',
  preferDirect: 'Prefer direct play',
  preferDirectHint:
    'Plays a file this device may refuse as it is first, and has the server convert it only if that fails.',
  allowTranscode: 'Allow transcoding',
  allowTranscodeHint:
    "Lets the server re-encode what this device can't play. Off, such a file doesn't play here.",
  away: 'Away from home',
  awayNote: 'The largest picture a transcode is sent at when raven is reached over the internet.',
  // What the away cap is called, as the web's server settings name the same heights.
  heights: { uhd: '4K', fullHd: '1080p', hd: '720p' },
  subtitles: 'Subtitles',
  subtitlesNote: 'How subtitles look on this device, on every video. Each device keeps its own.',
  subtitleSize: 'Size',
  subtitleColour: 'Colour',
  // How the account writes its dates, in the web's words.
  dates: {
    heading: 'Dates',
    help: 'How dates are written, on album cards and wherever else a date is short. Your choice follows your account to every app.',
    format: 'Date format',
    failed: (message: string) => `Could not save your date format: ${message}`,
  },
  // Settings' tabs, the web's, each a group of related settings; the owner's Admin and Users last.
  tabs: {
    label: 'Settings',
    playback: 'Playback',
    subtitles: 'Subtitles',
    servers: 'Servers',
    account: 'Account',
    thisApp: 'This app',
    advanced: 'Advanced',
    requests: 'Requests',
    admin: 'Admin',
    users: 'Users',
  },
  ...playbackPrefsCopy({ press: 'press' }),
  upNext: 'Up next',
  // The section that picks how Now Playing's cover draws its equalizer.
  nowPlaying: 'Now Playing',
  advanced: {
    heading: 'Advanced',
    help: 'For this device only.',
    linger: "Hide the player's controls after",
    lingerHint: ({ min, max }: RangeHintProps) =>
      `How long the controls stay over the video once the screen or the remote goes quiet, from ${min} to ${max} seconds.`,
  },
  requests: REQUESTS_COPY,
} as const

type DeviceAskProps = { device: string; email: string }

// Approving the code a TV shows, in the words of Raven web's `/link`, which does the same.
export const LINK_COPY = {
  title: 'Sign in on your TV',
  enterLead: 'Type the code your TV is showing.',
  code: 'Code',
  codePlaceholder: 'BCDF-GHJK',
  continue: 'Continue',
  scan: 'Scan the QR code',
  scanTitle: 'Scan the code on your TV',
  scanStarting: 'Starting the camera',
  scanLead: 'Hold the QR code on your TV in front of the camera.',
  scanDenied: 'raven could not use the camera. Type the code your TV is showing instead.',
  // The camera's picture, said aloud.
  camera: 'Camera',
  typeInstead: 'Type the code instead',
  checking: 'Looking for your TV',
  unknownTitle: 'That code is not waiting',
  unknownLead:
    'It may have run out, or have a letter wrong. Check the code on your TV, or ask it for a new one.',
  confirmTitle: 'Sign in on this TV?',
  asks: ({ device, email }: DeviceAskProps) => `${device} wants to sign in to raven as ${email}.`,
  // The check that stops someone else's code being approved by mistake.
  onlyIf: 'Only approve if your TV is showing this code right now:',
  approve: 'Approve',
  approving: 'Approving',
  cancel: 'Not my TV',
  approvedTitle: 'Your TV is signing in',
  approvedLead: 'You can put your phone down. The TV opens raven in a few seconds.',
  done: 'Done',
  failedTitle: 'Could not reach your account',
  failedLead: 'raven could not check that code. Try again in a moment.',
  tryAgain: 'Try again',
} as const

// Settings' Profile, at the top of Account: the account's username and picture, which follow it to every app.
export const PROFILE_COPY = {
  ...PROFILE_SHARED_COPY,
  help: 'Your username and picture follow your account to every app. Choose a picture in Raven on the web.',
  tvHelp:
    'Your username and picture follow your account to every app. Change them in Raven on a phone or the web.',
  noUsername: 'None yet',
  pictureOf: (name: string) => `Profile picture of ${name}`,
  save: 'Save username',
  saved: 'Username saved.',
  problems: {
    ...PROFILE_SHARED_COPY.problems,
    characters: 'A username uses only letters, digits, dots, dashes and underscores.',
  } as const satisfies Record<UsernameProblem, string>,
} as const

// Settings' Pinned libraries, in the web's words.
export const PINS_COPY = {
  ...PIN_LIST_COPY,
  help: 'The libraries in your menu and on Home, in this order, on every device, whichever server is in use.',
  up: 'Up',
  down: 'Down',
  unpin: 'Unpin',
} as const

// Settings' Servers section, in the web's words but the https ones, which a device has no page to need.
export const SERVERS_COPY = {
  heading: 'Servers',
  help: 'Where this app finds its media. The server in use gives every library, picture and stream; your servers follow your account to every device, and the libraries the owner pins show on every one.',
  home: 'Home',
  inUse: 'In use',
  tags: (tags: readonly string[]) => tags.join(' · '),
  use: 'Use',
  switchToName: (name: string) => `Use ${name}`,
  rename: 'Rename',
  renameName: (name: string) => `Rename ${name}`,
  newName: 'New name',
  save: 'Save',
  cancel: 'Cancel',
  remove: 'Remove',
  removeName: (name: string) => `Remove ${name}`,
  badName: 'A name needs 1 to 80 characters, with no hidden ones.',
  noAccount: 'Sign in to keep a name on your account.',
  add: 'Add server',
  adding: 'Checking',
  address: 'Server address',
  addressHint: 'Its address, as https://raven.example.com:8443.',
  signInToAdd: 'Sign in to keep more servers on your account.',
  showPinServers: 'Show the server on pinned libraries',
  showPinServersHint:
    'While you keep more than one server, each pinned library names its server under it in the menu.',
  failed: (message: string) => `That did not work: ${message}`,
  problems: {
    address:
      'That is not a server address. Type its http or https address, with its port if it has one.',
    listed: 'That server is already on your list.',
    full: 'Your list is full. Remove a server first.',
    unreachable: 'That server did not answer. Check the address and try again.',
    tooOld: 'That server is too old to switch to. Update it first.',
    signedOut: 'Sign in to keep more servers on your account.',
  },
} as const

export const SIGN_IN_COPY = {
  title: 'Sign in to continue',
  email: 'Email',
  password: 'Password',
  badAccount: 'Enter your email and password.',
  wrongAccount: 'Email or password is incorrect.',
  unreachable: "Couldn't reach raven. Check your connection and try again.",
  notAdded: "This server couldn't be added. Try its address again.",
  full: 'This device already keeps as many servers as it can.',
  signIn: 'Sign in',
  forgot: 'Forgot password?',
  // What "Forgot password?" says once pressed; the link in the email opens Raven in a browser.
  reset: {
    sent: 'If that address has an account, a link to choose a new password is on its way. Open it on a phone or a computer.',
    rateLimited: 'Wait a moment before asking again.',
    unreachable: "Couldn't reach Raven. Check your connection and try again.",
    needsEmail: 'Enter your email first, then ask again.',
  },
  // The spec's words for a server without `RAVEN_MEDIA_SECRET`, which the app then plays from with its cookie.
  ticketsOff:
    "This server can't hand out media tickets. Set RAVEN_MEDIA_SECRET on it to play in the app",
  continue: 'Continue',
  // What a signed-in phone is shown before it approves a device's code.
  deviceNames: {
    tvos: 'Raven on Apple TV',
    androidTv: 'Raven on Android TV',
    ipad: 'Raven on iPad',
    iphone: 'Raven on iPhone',
    androidPhone: 'Raven on Android phone',
  },
  // Apple's remote has no key for a field; its microphone button and a nearby iPhone do the typing.
  appleTvHint:
    'Typing with the remote? Hold its microphone button to say a field, or type on your iPhone when it offers its keyboard.',
} as const

export const ALBUM_COPY = {
  opening: 'Opening the album',
  missing: 'This album is not on the server.',
} as const

export const SAGA_COPY = {
  ...SAGA_SHARED_COPY,
  opening: 'Opening the saga',
  missing: 'This saga is not on the server.',
} as const

export const ARTIST_COPY = {
  opening: 'Opening the artist',
  missing: 'This artist is not on the server.',
} as const

export const PLAYLIST_COPY = {
  opening: 'Opening the playlist',
  missing: 'This playlist is not on the server.',
  failed: (why: string) => `Could not change the playlist: ${why}`,
} as const

// The Streams page's own words; the rest are every Raven's (`STREAMING_COPY`).
export const STREAMS_COPY = {
  opening: 'Opening Streams',
  ownersOnly: 'Only the owner can see who is streaming.',
  outOfReach: "Couldn't reach Raven. Check your connection and try again.",
} as const
