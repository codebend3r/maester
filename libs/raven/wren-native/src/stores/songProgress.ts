import { useSongProgress } from '@raven/wren-data'
import { accountIdOf } from '@raven/native/headless'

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
