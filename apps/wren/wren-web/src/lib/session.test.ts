import { describe, expect, it, mock } from 'bun:test'
import { KEY_PREFIXES, useAudioQueue } from '@raven/ui/headless'
import { AuthRetryableFetchError } from '@supabase/supabase-js'
import type { AuthClient } from '@/lib/authClient'
import { queryClient } from '@/lib/queryClient'
import { signOut } from '@/lib/session'
import { useAuthSession } from '@/stores/authSession'
import { fakeAuthClient } from '@/test/authClient'
import { AIRBAG } from '@/test/music'

const holding = (calls: Partial<AuthClient>): void =>
  useAuthSession.setState({ client: fakeAuthClient({ calls }).client })

describe('signOut', () => {
  it("ends the session and empties the account's answers and queue", async () => {
    const ended = mock(async () => ({ error: null }))
    holding({ signOut: ended })
    queryClient.setQueryData(KEY_PREFIXES.libraries, [])
    useAudioQueue.getState().playTracks({ tracks: [AIRBAG] })

    await signOut({ queryClient })

    expect(ended).toHaveBeenCalledTimes(1)
    expect(queryClient.getQueryData(KEY_PREFIXES.libraries)).toBeUndefined()
    expect(useAudioQueue.getState().queue.order).toHaveLength(0)
  })

  it('ends the local session when Supabase cannot be reached to end its own', async () => {
    const scopes: unknown[] = []
    holding({
      signOut: async (options) => {
        scopes.push(options?.scope ?? null)
        return { error: scopes.length === 1 ? new AuthRetryableFetchError('offline', 0) : null }
      },
    })

    await signOut({ queryClient })

    expect(scopes).toEqual([null, 'local'])
  })
})
