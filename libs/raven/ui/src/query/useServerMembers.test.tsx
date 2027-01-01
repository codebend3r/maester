import { afterEach, describe, expect, it, spyOn } from 'bun:test'
import { QueryClient } from '@tanstack/react-query'
import { act, cleanup, waitFor } from '@testing-library/react'
import { AUTH_REFUSALS, type Account, ApiError, MEMBER_STATUSES } from '@raven/core'
import { ravenQueriesFor } from '@/query/ravenQueries'
import { useServerMembers } from '@/query/useServerMembers'
import { recordingApi } from '@/test/recordingApi'
import { renderQueryHook } from '@/test/renderQueryHook'

const { api } = recordingApi({ body: null })
const queries = ravenQueriesFor(api)

const WAITING: Account = {
  id: 'account-1',
  email: 'mika@example.com',
  status: MEMBER_STATUSES.pending,
  isOwner: false,
}

const spies = { list: spyOn(api, 'listMembers'), set: spyOn(api, 'setMemberStatus') }

const setUp = (userId: string | null) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return renderQueryHook({ client, hook: () => useServerMembers({ api, queries, userId }) })
}

describe('useServerMembers', () => {
  afterEach(() => {
    cleanup()
    Object.values(spies).forEach((spy) => spy.mockReset())
  })

  it('moves an account at once, and puts it back when the server refuses', async () => {
    spies.list.mockResolvedValue([WAITING])
    const answer = Promise.withResolvers<Account>()
    spies.set.mockReturnValue(answer.promise)
    const { result } = setUp('owner')
    await waitFor(() => expect(result.current.members.data).toEqual([WAITING]))
    act(() =>
      result.current.setStatus.mutate({
        id: WAITING.id,
        change: { status: MEMBER_STATUSES.approved },
      }),
    )
    await waitFor(() =>
      expect(result.current.members.data?.at(0)?.status).toBe(MEMBER_STATUSES.approved),
    )
    await act(async () => answer.reject(new Error('refused')))
    await waitFor(() => expect(result.current.members.data).toEqual([WAITING]))
    expect(result.current.setStatus.failure?.message).toBe('refused')
  })

  it('reads nothing until the owner is known', () => {
    const { result } = setUp(null)
    expect(result.current.members.data).toBeUndefined()
    expect(spies.list).not.toHaveBeenCalled()
  })

  it('tells the refusal of someone who is not the owner from any other failure', async () => {
    spies.list.mockRejectedValue(new Error('offline'))
    const offline = setUp('owner')
    await waitFor(() => expect(offline.result.current.members.isError).toBe(true))
    expect(offline.result.current.isRefused).toBe(false)
    cleanup()
    spies.list.mockRejectedValue(
      new ApiError({
        status: 403,
        message: 'No',
        refusal: { message: 'No', reason: AUTH_REFUSALS.notOwner },
      }),
    )
    const refused = setUp('owner')
    await waitFor(() => expect(refused.result.current.isRefused).toBe(true))
  })
})
