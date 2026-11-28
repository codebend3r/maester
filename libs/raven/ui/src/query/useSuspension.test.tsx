import { describe, expect, it } from 'bun:test'
import {
  AUTH_CONFIG_STATES,
  AUTH_PATHS,
  DEFAULT_ADMIN_EMAIL,
  MEMBER_STATUSES,
  createApiClient,
} from '@raven/core'
import { QueryClient } from '@tanstack/react-query'
import { waitFor } from '@testing-library/react'
import { ravenQueriesFor } from '@/query/ravenQueries'
import { useSuspension } from '@/query/useSuspension'
import { renderQueryHook } from '@/test/renderQueryHook'

const USER_ID = '00000000-0000-4000-8000-000000000001'
const ADMIN_EMAIL = 'owner@example.com'

type StatusQueriesProps = {
  status: (typeof MEMBER_STATUSES)[keyof typeof MEMBER_STATUSES]
  /** The address the server's config names; left out, as an older server does. */
  adminEmail?: string
}

/** A server that answers `/api/auth/config` with `adminEmail` and `/api/me` with `status`, recording every path it is asked. */
const statusQueries = ({ status, adminEmail }: StatusQueriesProps) => {
  const paths: string[] = []
  const api = createApiClient({
    fetch: async (url) => {
      const path = new URL(url, 'http://raven.test').pathname
      paths.push(path)
      const body =
        path === AUTH_PATHS.config
          ? { state: AUTH_CONFIG_STATES.off, adminEmail }
          : { id: USER_ID, email: 'a@b.c', status, isOwner: false }
      return {
        ok: true,
        status: 200,
        statusText: 'OK',
        json: async () => body,
        text: async () => JSON.stringify(body),
      }
    },
  })
  return { queries: ravenQueriesFor(api), paths }
}

const freshClient = () => new QueryClient({ defaultOptions: { queries: { retry: false } } })

describe('useSuspension', () => {
  it("is suspended once the signed-in account's answer says so, naming the server's address", async () => {
    const { queries } = statusQueries({
      status: MEMBER_STATUSES.suspended,
      adminEmail: ADMIN_EMAIL,
    })
    const { result } = renderQueryHook({
      client: freshClient(),
      hook: () => useSuspension({ queries, userId: USER_ID }),
    })

    expect(result.current.isSuspended).toBe(false)
    await waitFor(() => expect(result.current.contact.contact).toBe(ADMIN_EMAIL))
    expect(result.current.isSuspended).toBe(true)
    expect(result.current.contact.mailto).toBe(`mailto:${ADMIN_EMAIL}`)
  })

  it('names the default address when the server names none', async () => {
    const { queries, paths } = statusQueries({ status: MEMBER_STATUSES.suspended })
    const { result } = renderQueryHook({
      client: freshClient(),
      hook: () => useSuspension({ queries, userId: USER_ID }),
    })

    await waitFor(() => expect(paths).toContain(AUTH_PATHS.config))
    await waitFor(() => expect(result.current.isSuspended).toBe(true))
    expect(result.current.contact.contact).toBe(DEFAULT_ADMIN_EMAIL)
  })

  it('stays unsuspended for an approved member, and never asks for the config', async () => {
    const { queries, paths } = statusQueries({ status: MEMBER_STATUSES.approved })
    const { result } = renderQueryHook({
      client: freshClient(),
      hook: () => useSuspension({ queries, userId: USER_ID }),
    })

    await waitFor(() => expect(paths).toEqual([AUTH_PATHS.me]))
    expect(result.current.isSuspended).toBe(false)
  })

  it('asks nothing and is unsuspended while no one is signed in', () => {
    const { queries, paths } = statusQueries({ status: MEMBER_STATUSES.suspended })
    const { result } = renderQueryHook({
      client: freshClient(),
      hook: () => useSuspension({ queries, userId: null }),
    })

    expect(result.current.isSuspended).toBe(false)
    expect(paths).toHaveLength(0)
  })
})
