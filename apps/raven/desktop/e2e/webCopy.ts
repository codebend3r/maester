/**
 * The web pages' words the specs find things by, as `apps/raven/web/src` says them in its own
 * copy files, which this project cannot import: each is checked against the page it names by the
 * test that reads it, so a changed word fails here.
 */
export const WEB_COPY = {
  home: 'Home',
  settings: 'Settings',
  favourites: 'Favourites',
  favourite: 'Favourite',
  watched: 'Watched',
  play: 'Play',
  sort: 'Sort',
  account: 'Account',
  signOut: 'Sign out',
  signInTitle: 'Sign in to watch',
  // The row of browsing places along the top of every page, and the side menu's music entry there.
  browse: 'Browse',
  music: 'Music',
  // A library's page.
  allSection: 'All',
  librarySections: 'Sections',
  libraryDownloads: /^Downloads/u,
  libraryDownloaded: 'Downloaded',
  librarySeason: ({ season, episodes }: LibrarySeasonProps) =>
    `Season ${season} · ${episodes} episodes`,
  viewMenu: 'View options',
  grid: 'Grid',
  orderAscending: 'Order: A to Z',
  orderDescending: 'Order: Z to A',
  // A show's, a season's and an episode's pages.
  seasons: 'Seasons',
  episodes: 'Episodes',
  neighbours: 'Episodes either side',
  nextEpisode: (title: string) => `Next: ${title}`,
  watchedEpisode: (title: string) => `Watched ${title}`,
  watchedOf: ({ watched, count }: WatchedOfProps) => `${watched} of ${count} watched`,
  // A title's page once it has a saved spot, and Home's row of them.
  resumeFrom: /^Resume from \d+:\d{2}$/u,
  fromStart: 'Play from the beginning',
  // The Watched cell beside a title's scores: a film's two words, how far through one under way, and how much is left beside its actions.
  watchedValues: { no: 'No', yes: 'Yes' },
  watchedSoFar: /^\d+%$/u,
  timeLeft: /\d+[smh]( \d+m)? left$/u,
  continueWatching: 'Continue watching',
  playTitle: (title: string) => `Play ${title}`,
  // Search, on Home.
  searchEveryLibrary: 'Search every library',
  searchResultsFor: (query: string) => `Search results for ${query}`,
  noMatches: (query: string) => `Nothing in any library matches "${query}".`,
  noFavourites:
    'Nothing is a favourite yet. Mark a title, an album or an artist with its heart and it waits here.',
  // An address no page answers.
  notFoundTitle: 'Nothing lives at this address',
  goHome: 'Go home',
  // Settings.
  sections: {
    account: 'Account',
    playback: 'Playback',
    subtitles: 'Subtitles',
    audio: 'Audio',
    downloads: 'Downloads',
    about: 'About',
  },
  autoplay: 'Autoplay',
  subtitleSize: 'Size',
  subtitleSizes: { medium: 'Medium', large: 'Large' },
  musicGroup: 'Music',
  // Where sound goes, which only Raven's Settings has.
  soundOutput: 'Sound output',
  storage: 'Storage',
  // Raven's version, and on a computer its release check.
  about: 'Raven',
  checkDaily: 'Check for updates daily',
  enterCode: 'Enter code',
  // The page a TV's code is approved on.
  link: {
    enterTitle: 'Sign in on your TV',
    code: 'Code',
    continue: 'Continue',
    confirmTitle: 'Sign in on this TV?',
    approve: 'Approve',
    cancel: 'Not my TV',
    approvedTitle: 'Your TV is signing in',
    unknownTitle: 'That code is not waiting',
  },
  // An album's page and the bar under it.
  tracks: 'Tracks',
  playTrack: (title: string) => `Play ${title}`,
  pauseTrack: (title: string) => `Pause ${title}`,
  miniPlayer: 'Mini-player',
  closePlayer: 'Stop the music and close the player',
  pause: 'Pause',
  trackPosition: 'Track position',
} as const

type LibrarySeasonProps = { season: number; episodes: number }

type WatchedOfProps = { watched: number; count: number }
