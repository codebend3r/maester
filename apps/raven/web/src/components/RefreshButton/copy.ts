export const REFRESH_BUTTON_COPY = {
  refresh: 'Refresh',
  refreshing: 'Refreshing',
  title: 'Fetch this title from TMDB again',
  couldNotRefresh: (message: string) => `Could not refresh: ${message}`,
} as const
