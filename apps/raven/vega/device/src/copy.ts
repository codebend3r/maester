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
  signInTitle: 'Sign in comes next',
  signInBody:
    'Raven on Fire TV signs in with a code from your phone in its next version. This build names no server, so there is nothing to show yet.',
} as const
