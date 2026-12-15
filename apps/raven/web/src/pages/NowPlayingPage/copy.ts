import { NOW_PLAYING_SHARED_COPY } from '@raven/ui/headless'
import { COMMON_COPY } from '@/lib/copy'

type QueueFacts = { count: number; length: string }

export const NOW_PLAYING_COPY = {
  ...NOW_PLAYING_SHARED_COPY,
  moveUp: 'Move up',
  removeFromQueue: 'Remove from queue',
  title: 'Now playing',
  empty: 'Nothing is playing. Open an album and press Play, or add tracks to the queue.',
  position: 'Position',
  queue: 'Queue',
  queueFacts: ({ count, length }: QueueFacts) =>
    [COMMON_COPY.tracks(count), length].join(COMMON_COPY.separator),
  speedOption: (speed: number) => `${speed}×`,
  findingLyrics: 'Looking for lyrics…',
  lyricsFailed: 'Could not read the lyrics.',
} as const
