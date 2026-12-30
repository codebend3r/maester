import { MEMBER_STATUSES, SIGN_IN_ERRORS, type SignInErrorCopy } from '@raven/core'

type MarkSaidProps = { value: string; select: string }

type ToggleWordsProps = { words: string; isOn: boolean }

type SkippedProps = { isBack: boolean; seconds: number }

type HeldProps = { isBack: boolean; rate: number }

// Every word the Vega app shows or says aloud.
export const VEGA_COPY = {
  loading: 'Loading',
  failed: 'Raven could not reach the server.',
  retry: 'Try again',
  empty: 'Nothing to show yet.',
  play: 'Play',
  resume: 'Resume',
  resumeAt: (spot: string) => `Resume ${spot}`,
  timeLeft: (left: string) => `${left} left`,
  // The viewer's own marks in the status panel: each cell's caption, its words, and what it says Select does.
  marks: {
    // What the status panel is called aloud.
    yours: 'Yours',
    yourRating: 'Your rating',
    rate: 'Rate',
    watched: 'Watched',
    binging: 'Binging',
    favourite: 'Favourite',
    on: 'On',
    off: 'Off',
    yes: 'Yes',
    no: 'No',
    tick: '✓',
    heart: '♥',
    percent: (percent: number) => `${percent}%`,
    // What the progress line along a picture's foot says.
    underWaySaid: (percent: number) => `${percent}% watched`,
    said: ({ value, select }: MarkSaidProps) => `${value}. ${select}`,
    ratingSaid: (rating: number) => `Your rating: ${rating} out of 100`,
    notRatedSaid: 'Your rating: none yet',
    watchedSaid: (value: string) => `Watched: ${value}`,
    bingingSaid: (value: string) => `Binging: ${value}`,
    favouriteSaid: (value: string) => `Favourite: ${value}`,
    selectToRate: 'Select to rate it.',
    selectToChangeRating: 'Select to change it.',
    selectToWatch: 'Select to mark it watched.',
    selectToUnwatch: 'Select to mark it unwatched.',
    selectToWatchAll: 'Select to mark every episode watched.',
    selectToUnwatchAll: 'Select to mark every episode unwatched.',
    selectToBinge: 'Select to start binging.',
    selectToStopBinging: 'Select to stop binging.',
    bingeLimit: 'You can binge up to four shows. Remove a show to make room for another.',
    selectToFavourite: 'Select to add it to your favourites.',
    selectToUnfavourite: 'Select to remove it from your favourites.',
  },
  // The sheet Your rating opens.
  ratingSheet: {
    caption: 'Your rating',
    scale: '/100',
    minus: '\u2212',
    plus: '+',
    save: 'Save rating',
    remove: 'Remove rating',
    hint: 'Left and right change it by one. Hold to move faster.',
    stepperSaid: (value: number) =>
      `Your rating: ${value} out of 100. Left and right change it by one. Select saves it.`,
  },
  // A Requests shelf's page: what its Hide requested button says of itself, and why no more came.
  requestShelf: {
    toggle: ({ words, isOn }: ToggleWordsProps) => `${words}: ${isOn ? 'On' : 'Off'}`,
    moreFailed: 'Could not load more. Move along the posters to try again.',
  },
  continueWatching: 'Continue watching',
  // The search through every library, by title and by the name of anyone who made one.
  search: {
    title: 'Search',
    label: 'Search every library',
    nothingMatches: (query: string) => `Nothing in any library matches "${query}".`,
  },
  // The player while the remote seeks.
  seek: {
    rate: (rate: number) => `${rate}×`,
    skipped: ({ isBack, seconds }: SkippedProps) =>
      `${isBack ? 'Back' : 'Forward'} ${seconds} seconds`,
    held: ({ isBack, rate }: HeldProps) =>
      `${isBack ? 'Rewinding' : 'Fast forwarding'} at ${rate}× speed`,
  },
  noWayToPlay: 'This video has no way to play on this device.',
  playbackFailed: 'This video stopped playing.',
  signIn: {
    title: 'Sign in to continue',
    email: 'Email',
    password: 'Password',
    submit: 'Sign in',
    // What the phone approving this TV's code is told is asking.
    deviceName: 'Raven on Fire TV',
  },
  // The account this TV is signed in with, and one the server lets no further in.
  account: {
    title: 'Account',
    signedInAs: (email: string) => `Signed in as ${email}.`,
    signOut: 'Sign out',
    checkAgain: 'Check again',
    held: {
      [MEMBER_STATUSES.pending]: {
        title: 'Waiting for approval',
        body: 'The owner of this Raven approves each new account by hand. You can start watching once they have.',
      },
      [MEMBER_STATUSES.revoked]: {
        title: 'Your access was removed',
        body: "The owner of this Raven removed this account's access. Ask them if you think that is a mistake.",
      },
      [MEMBER_STATUSES.suspended]: {
        title: 'Your access is suspended',
        body: 'The owner of this Raven has suspended this account for now. You can watch again once they restore your access.',
      },
    },
  },
} as const

// What each sign-in error says; a refusal says the account service's own words.
export const SIGN_IN_ERROR_COPY = {
  [SIGN_IN_ERRORS.missing]: 'Enter your email and password.',
  [SIGN_IN_ERRORS.badCredentials]: 'Email or password is incorrect.',
  [SIGN_IN_ERRORS.unreachable]: "Couldn't reach Raven. Check your connection and try again.",
  [SIGN_IN_ERRORS.full]: 'This TV already keeps as many servers as it can.',
  [SIGN_IN_ERRORS.notAdded]: "This server couldn't be added.",
} as const satisfies SignInErrorCopy
