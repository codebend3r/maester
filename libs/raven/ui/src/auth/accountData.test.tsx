import { describe, expect, it } from 'bun:test'
import { QueryClient } from '@tanstack/react-query'
import { AUTH_CONFIG_STATES, AUTH_COOKIE, type AuthConfig } from '@raven/core'
import { accountDataOf } from '@/auth/accountData'
import { KEY_PREFIXES } from '@/query/keys'
import { ravenQueriesFor } from '@/query/ravenQueries'
import { api } from '@/test/api'
import { renderQueryHook } from '@/test/renderQueryHook'

const READY: AuthConfig = {
  state: AUTH_CONFIG_STATES.ready,
  serverId: 'home',
  supabaseUrl: 'http://127.0.0.1:54321',
  publishableKey: 'sb_publishable_test',
  webUrl: 'http://localhost:5175',
  cookieName: AUTH_COOKIE,
}

const { authConfigQuery } = ravenQueriesFor(api)

type ReadingProps = { config: AuthConfig | null; userId: string | null }

const reading = ({ config, userId }: ReadingProps) => {
  const client = new QueryClient({ defaultOptions: { queries: { enabled: false } } })
  if (config !== null) client.setQueryData(KEY_PREFIXES.authConfig, config)
  const { accountDataFor, useAccountData } = accountDataOf({
    authConfigQuery,
    readAccessToken: () => null,
    useUserId: () => userId,
  })
  return { accountDataFor, ...renderQueryHook({ hook: useAccountData, client }) }
}

describe('accountDataOf', () => {
  it("hands over the project's one client, who is signed in and the server's id", () => {
    const { accountDataFor, result } = reading({ config: READY, userId: 'alice' })

    expect(result.current).toEqual({
      client: accountDataFor(READY),
      userId: 'alice',
      serverId: 'home',
      isConfigRead: true,
    })
    expect(accountDataFor(READY)).toBe(accountDataFor(READY))
  })

  it('has no client before the config is read', () => {
    const { result } = reading({ config: null, userId: null })

    expect(result.current).toEqual({
      client: null,
      userId: null,
      serverId: null,
      isConfigRead: false,
    })
  })
})
