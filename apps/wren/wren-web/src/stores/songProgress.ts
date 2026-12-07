import type { Track } from '@raven/core'
import {
  SONG_PROGRESS_KEY,
  type SongProgress,
  mergedSongProgressOf,
  songNoteOf,
  songProgressFor,
  withSongNote,
} from '@raven/wren'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'

// One moment of a song's play, as the player reports it.
type NoteSongProps = {
  serverId: string
  track: Pick<Track, 'id' | 'albumId' | 'libraryId' | 'duration'>
  // Seconds in.
  position: number
}

type KeepForProps = {
  // The account signed in now; null signed out.
  accountId: string | null
}

type SongProgressState = {
  // The account the songs belong to; null until one signs in.
  ownerId: string | null
  songs: SongProgress[]
  // Notes where a song is: partway, at its end, or not yet begun, which changes nothing.
  note: (props: NoteSongProps) => void
  // Keeps the songs for `accountId`, as `songProgressFor` says: only another account forgets them.
  keepFor: (props: KeepForProps) => void
}

/**
 * Each song's progress in this browser alone, persisted to localStorage and guarded when read:
 * where it was left partway and when, and when it last played to its end. Nothing of it goes to
 * the server, so another device keeps its own. It belongs to the account that signed in: a
 * sign-out or a lapsed session keeps it, and only another account signing in forgets it.
 */
export const useSongProgress = create<SongProgressState>()(
  persist(
    (set) => ({
      ownerId: null,
      songs: [],
      note: ({ serverId, track, position }) =>
        set(({ songs }) => ({
          songs: withSongNote({
            songs,
            serverId,
            track,
            note: songNoteOf({ position, duration: track.duration }),
            at: new Date().toISOString(),
          }),
        })),
      keepFor: ({ accountId }) =>
        set(({ ownerId, songs }) => songProgressFor({ ownerId, songs, accountId })),
    }),
    {
      name: SONG_PROGRESS_KEY,
      storage: createJSONStorage(() => window.localStorage),
      partialize: ({ ownerId, songs }) => ({ ownerId, songs }),
      // What played before the kept progress was read stands over what was read.
      merge: (saved, current) => ({
        ...current,
        ...mergedSongProgressOf({ current, saved }),
      }),
    },
  ),
)
