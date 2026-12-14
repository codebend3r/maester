export const USER_RATING_COPY = {
  rate: 'Rate',
  caption: 'Your rating',
  rated: (rating: number) => `Your rating ${rating}`,
  title: (name: string) => `Rate ${name}`,
  score: 'Your rating, from 0 to 100',
  scoreSaid: (rating: number) => `${rating} out of 100`,
  outOf: '/100',
  hint: 'Only you see this. It is the same on every device you sign in on.',
  save: 'Save rating',
  remove: 'Remove rating',
  failed: 'The rating could not be saved. Try again.',
} as const
