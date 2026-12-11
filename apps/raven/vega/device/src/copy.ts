// Every word the Vega app shows or says aloud.
export const VEGA_COPY = {
  loading: 'Loading',
  failed: 'Raven could not reach the server.',
  retry: 'Try again',
  empty: 'Nothing to show yet.',
  play: 'Play',
  resume: 'Resume',
  yourRating: (rating: number) => `Your rating: ${rating} out of 100`,
  notRated: 'Your rating: none yet',
  rateLower: 'Lower',
  rateHigher: 'Higher',
  rateLowerSaid: 'Lower your rating',
  rateHigherSaid: 'Raise your rating',
  removeRating: 'Remove rating',
  continueWatching: 'Continue watching',
  noWayToPlay: 'This video has no way to play on this device.',
  playbackFailed: 'This video stopped playing.',
  signInTitle: 'Sign in comes next',
  signInBody:
    'Raven on Fire TV signs in with a code from your phone in its next version. This build names no server, so there is nothing to show yet.',
} as const
