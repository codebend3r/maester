import { BINGE_SHARED_COPY } from '@raven/ui/headless'

export const BINGE_COPY = {
  ...BINGE_SHARED_COPY,
  binging: 'Binging',
  on: 'On',
  off: 'Off',
  add: 'Mark as binging',
  remove: 'Stop binging',
  limit: 'You can binge up to four shows. Remove a show to make room for another.',
  tip: 'Mark this show as binging to put it first on your home page. Keep up to four shows within easy reach.',
  dismiss: 'Got it',
  emptyTitle: 'Your next episode, always within reach',
  emptyBody:
    'Binge keeps the shows you are watching most at the front of your home page. Choose up to four TV shows and spend less time browsing, more time enjoying the story.',
  emptyHelp:
    'Open a TV show and select Mark as binging to get started. You can change your selection at any time.',
  browse: 'Explore your libraries',
  loading: 'Loading your binge shows',
  unavailable: 'A selected show could not be loaded. Try again later or remove it to free a space.',
  retry: 'Try again',
} as const
