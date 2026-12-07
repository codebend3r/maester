import type { Track } from '@raven/core'
import { accountIdOf, loadPersisted } from '@raven/native/headless'
import { UNCONFIGURED_STORAGE } from '@raven/ui/headless'
import {
  SONG_PROGRESS_KEY,
  type SongProgress,
  mergedSongProgressOf,
  songNoteOf,
  songProgressFor,
  withSongNote,
} from '@raven/wren'
import { create } from 'zustand'
import { type StateStorage, createJSONStorage, persist } from 'zustand/middleware'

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
 * Each song's progress on this device alone, persisted to AsyncStorage and guarded when read:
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
      storage: createJSONStorage(() => UNCONFIGURED_STORAGE),
      skipHydration: true,
      partialize: ({ ownerId, songs }) => ({ ownerId, songs }),
      // What played before the kept progress was read stands over what was read.
      merge: (saved, current) => ({
        ...current,
        ...mergedSongProgressOf({ current, saved }),
      }),
    },
  ),
)

type ConfigureSongProgressProps = { storage: StateStorage }

// Gives the songs' progress its storage, AsyncStorage in the app, and reads it back from it.
export const configureSongProgress = async ({ storage }: ConfigureSongProgressProps) => {
  await loadPersisted({ store: useSongProgress, storage })
}

// Who is signed in, as an account session store holds it.
type AccountState = Parameters<typeof accountIdOf>[0]

// Hears each change of the account session, with the state before it.
type AccountListener = (state: AccountState, previous: AccountState) => void

// The slice of an account session store the forgetting reads: each change, until it stops.
type WatchedAccount = { subscribe: (listener: AccountListener) => () => void }

type KeepSongProgressForAccountProps = {
  // Who is signed in: Wren's account session, `useWrenAccount`.
  session: WatchedAccount
}

/**
 * Hands the songs' progress to whoever signs in, as the web hands its own: a sign-out, a refresh
 * the server refused and the same account signing back in keep it, so a lapsed session loses no
 * song left partway, and only another account signing in forgets it, so it never sees what the
 * last one played. Hands back the way to stop.
 */
export const keepSongProgressForAccount = ({
  session,
}: KeepSongProgressForAccountProps): (() => void) =>
  session.subscribe((state, previous) => {
    const accountId = accountIdOf(state)
    if (accountId === accountIdOf(previous)) return
    useSongProgress.getState().keepFor({ accountId })
  })
