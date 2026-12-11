import { RATING_SOURCES, REPEAT_MODES, type RepeatMode } from '@raven/core'

import type { PersonCard } from '@/queries/itemPage'

// The name every form wears above its own title, always in the display font.
export const FORM_COPY = { wordmark: 'Raven' } as const

// The way back to Home every screen but Home, sign-in and the player wears at its top left.
export const HOME_NAV_COPY = { home: 'Home' } as const

// The TV grid's size picker, and what each size is called.
export const GRID_SIZE_COPY = {
  label: 'Size',
  sizes: { small: 'Small', medium: 'Medium', large: 'Large' },
} as const

type CountedProps = { name: string; count: string }

// A library's controls under the thumb: its pages' picker, and the button a phone keeps its search box behind.
export const LIBRARY_CHROME_COPY = {
  // The pages' picker and its sheet, said with the open page as every picker is: "Section: All".
  section: 'Section',
  pages: 'Sections',
  showSearch: 'Show search',
  hideSearch: 'Hide search',
  // A page in the picker's sheet with how many it holds: "All, 1,204".
  counted: ({ name, count }: CountedProps) => `${name}, ${count}`,
} as const

// What a show panel says at its words' foot once every episode is watched.
export const PANEL_COPY = { allWatched: 'All watched' } as const

// The menus' way to the account's favourites.
export const FAVOURITES_ENTRY = { label: 'Favourites' } as const

// The side menus' way to every library on the server, pinned or not, and that screen's title.
export const LIBRARIES_ENTRY = { label: 'Libraries' } as const

// The menus' server switcher, in the web's words: shown while the account keeps several servers.
export const SERVER_SWITCHER_COPY = {
  servers: 'Servers',
  server: 'Server',
  // A server's row aloud, the one in use saying so.
  row: (name: string) => `Use ${name}`,
  inUse: (name: string) => `${name}, in use`,
} as const

// What the checkbox under a secret field says.
export const FIELD_COPY = { showPassword: 'Show password' } as const

// What an iPad's code to scan asks of the viewer; a TV's words are `DEVICE_SCAN_COPY`'s.
export const TOUCH_SCAN_COPY = {
  note: "Point your phone's camera at the code, then approve this iPad. No typing.",
} as const

// A TV picker's option chosen now, marked with a tick.
export const PICKER_LIST_COPY = { chosen: (label: string) => `✓ ${label}` } as const

type RatingSaidProps = { site: string; score: string; spoken: string; meaning: string }

// The ratings panel's words, the web's: each source's full name, the label under its score, what the number means and its scale.
export const RATING_PANEL_COPY = {
  ratings: 'Ratings',
  sources: {
    [RATING_SOURCES.letterboxd]: {
      site: 'Letterboxd',
      label: 'Letterboxd',
      meaning: 'Average member rating',
      shown: '/5',
      spoken: ' out of 5',
    },
    [RATING_SOURCES.imdb]: {
      site: 'IMDb',
      label: 'IMDb',
      meaning: 'Average user rating',
      shown: '/10',
      spoken: ' out of 10',
    },
    [RATING_SOURCES.metacritic]: {
      site: 'Metacritic',
      label: 'Metascore',
      meaning: 'Weighted critic score',
      shown: '/100',
      spoken: ' out of 100',
    },
    [RATING_SOURCES.tmdb]: {
      site: 'TMDB',
      label: 'TMDB',
      meaning: 'Average user rating',
      shown: '/10',
      spoken: ' out of 10',
    },
  },
  // One score as it is read out: "Metacritic: 72 out of 100. Weighted critic score."
  itemLabel: ({ site, score, spoken, meaning }: RatingSaidProps) =>
    `${site}: ${score}${spoken}. ${meaning}.`,
} as const

type PersonLabelProps = Pick<PersonCard, 'name' | 'role'>

export const ITEM_LAYOUT_COPY = {
  // The mark at the end of a version's row, which plays it.
  play: '▶',
  // The show's title art or name over an episode or a season, pressed to go back to the show's page; apart from the links row's "Go to".
  backTo: (name: string) => `Back to ${name}`,
  // A person as they are read out: "Ana Ruiz, Director".
  person: ({ name, role }: PersonLabelProps) => `${name}, ${role}`,
  // A file's fact's values in a list: "English, French".
  values: (values: readonly string[]) => values.join(', '),
} as const

// What a screen reader says of a chip of the picture's: "Video resolution: 4K".
export const FACT_CHIP_COPY = {
  videoResolution: (resolution: string) => `Video resolution: ${resolution}`,
  videoCodec: (codec: string) => `Video codec: ${codec}`,
} as const

type ChapterLabelProps = { title: string; at: string }

// The words both platforms' music pages say.
export const MUSIC_COPY = {
  // What a long press on a cover does, as the screen reader offers it.
  coverHoldAction: 'More about it',
  coverHoldHint: 'Shows more about it, and goes to its album or artist',
  play: 'Play',
  pause: 'Pause',
  shuffle: 'Shuffle',
  shuffleOn: 'Shuffle on',
  shuffleOff: 'Shuffle off',
  repeat: {
    [REPEAT_MODES.off]: 'Repeat off',
    [REPEAT_MODES.all]: 'Repeat all',
    [REPEAT_MODES.one]: 'Repeat one',
  } as const satisfies Record<RepeatMode, string>,
  playNext: 'Play next',
  addToQueue: 'Add to queue',
  previous: 'Previous',
  next: 'Next',
  nowPlaying: 'Now Playing',
  nothingPlaying: 'Nothing is playing.',
  upNext: 'Up next',
  // The two tabs of Now Playing's pane, as they are read out together.
  panes: 'Up next and lyrics',
  // The format and quality line, read as one sentence: "Playing in FLAC, 16-bit, 44.1 kHz."
  qualityLabel: (facts: readonly string[]) => `Playing in ${facts.join(', ')}.`,
  clear: 'Clear',
  remove: 'Remove',
  removeTrack: (title: string) => `Remove ${title}`,
  openNowPlaying: 'Open Now Playing',
  closePlayer: 'Stop the music and close the player',
  goTo: (name: string) => `Go to ${name}`,
  favourite: 'Favourite',
  favouriteFailed: 'Could not change the favourite.',
  playlist: 'Playlist',
  newPlaylist: 'New playlist',
  create: 'Make',
  rename: 'Rename',
  renamePlaylist: 'Rename playlist',
  delete: 'Delete',
  deletePlaylist: (name: string) => `Delete ${name}?`,
  deleteNote: 'Its tracks stay in the library.',
  addToPlaylist: 'Add to playlist',
  addTrackToPlaylist: (title: string) => `Add ${title} to a playlist`,
  added: (playlist: string) => `Added to ${playlist}.`,
  up: 'Up',
  moveUp: (title: string) => `Move ${title} up`,
  removeFrom: (title: string) => `Remove ${title} from the playlist`,
  emptyPlaylist: (name: string) =>
    `Nothing in ${name} yet. Add tracks from an album, or from Now Playing.`,
  lyrics: 'Lyrics',
  noLyrics: 'No lyrics for this track.',
  // The lyrics column on a TV: select makes it large, select again small.
  lyricsEnlarge: 'Lyrics. Select to make them larger',
  lyricsShrink: 'Lyrics. Select to make them smaller',
  crossfade: 'Crossfade',
  // A crossfade length as the picker names it: "Off", "12 seconds".
  crossfadeFor: (seconds: number) => (seconds === 0 ? 'Off' : `${seconds} seconds`),
  // The cover with the equalizer over it, named by its style: a select draws the next one.
  coverEqualizer: (style: string) =>
    `Album cover, with the equalizer as ${style}. Select for the next style`,
  // The equalizer in a cover's place, for a track with no artwork.
  equalizerAlone: (style: string) => `The equalizer, as ${style}. Select for the next style`,
  instrumental: '♪',
  chapters: 'Chapters',
  noChapters: 'This book names no chapters.',
  chapter: (n: number) => `Chapter ${n}`,
  previousChapter: 'Previous chapter',
  nextChapter: 'Next chapter',
  speed: 'Speed',
  // A speed as the picker names it: "1.25×".
  speedLabel: (speed: number) => `${speed}×`,
  tracks: { one: 'track', many: 'tracks' },
  albums: { one: 'album', many: 'albums' },
  artists: { one: 'artist', many: 'artists' },
  playlists: { one: 'playlist', many: 'playlists' },
  // Facts on one line: "1997 · 12 tracks · 53:21".
  facts: (facts: readonly string[]) => facts.join(' · '),
  // A chapter as it is read out: "Opening, 0:00".
  chapterLabel: ({ title, at }: ChapterLabelProps) => `${title}, ${at}`,
  appearsOn: 'Appears on',
} as const

// What stands where a locked library's videos would be, as the web's `LockedLibrary` says it.
export const LOCKED_LIBRARY_COPY = {
  locked: 'Locked',
  isLocked: (name: string) => `${name} is locked.`,
  unlock: 'Unlock',
  // A locked library's row in a side menu, as it is read out.
  lockedRow: (name: string) => `${name}, locked`,
} as const

// The PIN pad, in the web's `PinPadDialog`'s words.
export const PIN_PAD_COPY = {
  title: 'Unlock libraries',
  hint: 'Enter the PIN to open the locked libraries on this device.',
  pad: 'PIN pad',
  empty: 'Enter the PIN',
  dot: '●',
  entered: (count: number) => (count === 1 ? '1 digit entered' : `${count} digits entered`),
  backspace: 'Delete the last digit',
  unlock: 'Unlock',
  cancel: 'Cancel',
} as const

type SettingsTabNameProps = { label: string; count?: number }

// Settings' tabs as a screen reader names them.
export const SETTINGS_TABS_COPY = {
  // A tab, with how many it holds where it counts: "Requests, 3".
  name: ({ label, count }: SettingsTabNameProps) =>
    count === undefined ? label : `${label}, ${count}`,
} as const

// The words of a title's own rating, the account's mark from 0 to 100.
export const ITEM_RATING_COPY = {
  label: 'Your rating',
  none: 'No rating',
  mark: (rating: number) => `${rating} out of 100`,
} as const
