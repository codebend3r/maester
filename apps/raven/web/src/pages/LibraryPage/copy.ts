import { STUDIOS_COPY, plural } from '@raven/core'

import { COMMON_COPY } from '@/lib/copy'
import { APP_HOSTS } from '@/stores/appHost'

type FinishedEmptyProps = { name: string; percent: number }

type NoAlbumMatchesProps = { name: string; query: string }

type DolbyVisionEpisodesProps = { count: number; total: number }

export const LIBRARY_COPY = {
  noun: 'library',
  videos: 'videos',
  notMatchedCount: (count: string) => ` · ${count} not matched`,
  lock: 'Lock',
  lockTitle: 'Lock this library again: the PIN is asked for it the next time',
  sections: 'Sections',
  section: 'Section',
  browse: 'Browse',
  libraryTools: 'Library',
  manage: 'Manage',
  shows: 'shows',
  noShowsMatched: (name: string) =>
    `No show is found for the videos in ${name} yet. They wait under Not matched.`,
  gathering: (what: string) => `Gathering the ${what}`,
  saveFailed: (message: string) => `Could not save how this library is shown: ${message}`,
  changingView: 'Changing the view',
  inProgressEmpty: (name: string) =>
    `Nothing in progress in ${name}. A video left partway through waits here.`,
  inProgressUnsaved: (name: string) =>
    `${name} does not save where videos stop, so nothing waits here. Edit can turn that on.`,
  favouritesEmpty: (name: string) =>
    `No favourites in ${name} yet. Open a video's menu, from the button in its corner or a right click, and choose Favourite, or press the heart on a show's page.`,
  sagasEmpty: (name: string) =>
    `No sagas in ${name} yet. One shows here once two movies or more from the same TMDB collection are in the library.`,
  title: 'title',
  pointAt: (title: string) => `point these at the right ${title}`,
  fixShowMatch: 'Choose Fix match beside a show to point its folder at the right show.',
  fixFileMatch: (title: string) =>
    `Open a file's menu and choose Fix match to point it at the right ${title}.`,
  allMatched: (name: string) => `Every file in ${name} is matched.`,
  duplicatesEmpty: (name: string) => `No movie in ${name} has more than one file.`,
  dolbyVisionEmpty: (name: string) => `Nothing in ${name} is in Dolby Vision.`,
  // What Dolby Vision is, then what this screen makes of it: a browser's limits and the way round them, or the desktop app's word that it has none.
  dolbyVisionNote: {
    what: 'Dolby Vision is a premium HDR format that tunes brightness and colour scene by scene.',
    [APP_HOSTS.browser]: [
      'A browser cannot show all of it. DV5 titles play purple and green here; they need a Dolby Vision device, such as an Apple TV 4K or a Dolby Vision TV.',
      'DV7 titles, from 4K Blu-rays, play in HDR10 without their Dolby Vision layer.',
      'For a better experience, try the Raven desktop app, which plays every format of Dolby Vision.',
    ],
    [APP_HOSTS.desktop]: ['The desktop app plays every format of it, DV5 and DV7 alike.'],
  },
  dolbyVisionEpisodes: ({ count, total }: DolbyVisionEpisodesProps) =>
    `${count} of ${plural({ n: total, one: 'episode', many: 'episodes' })} in Dolby Vision`,
  finishedEmpty: ({ name, percent }: FinishedEmptyProps) =>
    `Nothing finished in ${name} yet. A video counts once playback gets ${percent}% of the way through, or when you mark it watched.`,
  fullHistory: 'Full history',
  searchLibrary: (name: string) => `Search ${name}`,
  searchAlbums: 'Search albums and artists',
  tracksFailed: (message: string) => `Could not read the tracks: ${message}`,
  noAlbumMatches: ({ name, query }: NoAlbumMatchesProps) =>
    `No album in ${name} matches "${query}".`,
  noAlbums: (name: string) =>
    `No albums in ${name} yet. A scan files each audio file under its album as it reads its tags.`,
  noUnmatchedAlbums: (name: string) => `Every album in ${name} has a MusicBrainz match.`,
  smartMatchAlbums: 'AI smart match',
  smartMatchStarted: (count: number) =>
    `Smart match started on ${plural({ n: count, one: 'unmatched album', many: 'unmatched albums' })}. Each result shows here as it lands, and stays in Notifications.`,
  searchArtists: 'Search artists',
  noArtists: (name: string) => `No artists in ${name} yet.`,
  artists: 'Artists',
  albumCount: (count: number) => plural({ n: count, one: 'album', many: 'albums' }),
  loadingArtists: 'Loading artists',
  sectionLabels: {
    all: COMMON_COPY.all,
    albums: COMMON_COPY.albums,
    artists: 'Artists',
    playlists: 'Playlists',
    unmatchedAlbums: 'Unmatched albums',
    inProgress: 'In progress',
    favourites: COMMON_COPY.favourites,
    downloads: COMMON_COPY.downloads,
    sagas: 'Sagas',
    studios: STUDIOS_COPY.title,
    notMatched: COMMON_COPY.notMatched,
    duplicates: 'Duplicates',
    dolbyVision: 'Dolby Vision',
    finished: 'Recently finished',
  },
} as const
