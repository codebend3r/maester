import { describe, expect, it, mock } from 'bun:test'
import { QueryClient } from '@tanstack/react-query'
import type { Session } from '@supabase/supabase-js'
import { followAccount, summaryOf } from '@/auth/sessionSummary'
import { KEY_PREFIXES } from '@/query/keys'

const ALICE = { accessToken: 'a', userId: 'alice' }
const BOB = { accessToken: 'b', userId: 'bob' }

describe('summaryOf', () => {
  it('keeps only the access token and who it is for', () => {
    const session: Session = {
      access_token: 'token',
      refresh_token: 'refresh',
      expires_in: 3600,
      token_type: 'bearer',
      user: {
        id: 'alice',
        aud: 'authenticated',
        app_metadata: {},
        user_metadata: {},
        created_at: '',
      },
    }

    expect(summaryOf(session)).toEqual({ accessToken: 'token', userId: 'alice' })
    expect(summaryOf(null)).toBeNull()
  })
})

const following = () => {
  const queryClient = new QueryClient()
  queryClient.setQueryData(KEY_PREFIXES.authConfig, { kept: true })
  queryClient.setQueryData(KEY_PREFIXES.libraries, [])
  const clearAccountState = mock(async () => undefined)
  return { queryClient, clearAccountState }
}

describe('followAccount', () => {
  it('keeps everything when the same account renews its token', () => {
    const { queryClient, clearAccountState } = following()

    followAccount({
      previous: ALICE,
      next: { ...ALICE, accessToken: 'renewed' },
      queryClient,
      clearAccountState,
    })

    expect(clearAccountState).not.toHaveBeenCalled()
    expect(queryClient.getQueryState(KEY_PREFIXES.libraries)?.isInvalidated).toBe(false)
  })

  it('drops what the account left behind when another one takes its place, or none does', () => {
    const { queryClient, clearAccountState } = following()

    followAccount({ previous: ALICE, next: BOB, queryClient, clearAccountState })
    followAccount({ previous: ALICE, next: null, queryClient, clearAccountState })

    expect(clearAccountState).toHaveBeenCalledTimes(2)
  })

  it('marks every answer but the auth config stale on a first sign in', () => {
    const { queryClient, clearAccountState } = following()

    followAccount({ previous: null, next: ALICE, queryClient, clearAccountState })

    expect(clearAccountState).not.toHaveBeenCalled()
    expect(queryClient.getQueryState(KEY_PREFIXES.libraries)?.isInvalidated).toBe(true)
    expect(queryClient.getQueryState(KEY_PREFIXES.authConfig)?.isInvalidated).toBe(false)
  })
})
