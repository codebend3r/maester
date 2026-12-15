import { REPEAT_MODES, type RepeatMode } from '@raven/core'

// Now Playing's words, the same on every host.
export const NOW_PLAYING_SHARED_COPY = {
  shuffleOn: 'Shuffle on',
  shuffleOff: 'Shuffle off',
  clear: 'Clear',
  // The two tabs of Now Playing's pane, as they are read out together.
  panes: 'Up next and lyrics',
  previousChapter: 'Previous chapter',
  nextChapter: 'Next chapter',
  speed: 'Speed',
  instrumental: '♪',
  noLyrics: 'No lyrics for this track.',
  noChapters: 'This book names no chapters.',
  chapter: (number: number) => `Chapter ${number}`,
} as const

// What the repeat button says in each of its modes.
export const REPEAT_COPY = {
  [REPEAT_MODES.off]: 'Repeat off',
  [REPEAT_MODES.all]: 'Repeat all',
  [REPEAT_MODES.one]: 'Repeat one',
} as const satisfies Record<RepeatMode, string>
