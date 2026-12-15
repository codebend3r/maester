const WATCHED_COPY = {
  notStarted: 'Not started',
  watched: (percent: number) => `${percent}% watched`,
} as const

// How much of a title was watched, as a ready download says it.
export const watchedLabel = (watched: number | null): string =>
  watched === null ? WATCHED_COPY.notStarted : WATCHED_COPY.watched(Math.round(watched * 100))
