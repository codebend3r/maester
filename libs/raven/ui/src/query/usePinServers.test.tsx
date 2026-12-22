import { describe, expect, it } from 'bun:test'
import { type AccountPreferences, DATE_FORMATS } from '@raven/core'
import { QueryClient } from '@tanstack/react-query'
import { act, waitFor } from '@testing-library/react'
import { usePinServersSetting } from '@/query/usePinServers'
import { renderQueryHook } from '@/test/renderQueryHook'

const USER_ID = '00000000-0000-4000-8000-000000000001'

describe('usePinServersSetting', () => {
  it("shows the servers until the account hides them, and keeps the account's date format", async () => {
    const written: AccountPreferences[] = []
    const client = {
      readPreferences: async () =>
        written.at(-1) ?? { showPinServers: true, dateFormat: DATE_FORMATS.dayFirst },
      setPreferences: async (preferences: AccountPreferences) => {
        written.push(preferences)
        return preferences
      },
    }
    const { result } = renderQueryHook({
      client: new QueryClient({ defaultOptions: { queries: { retry: false } } }),
      hook: () => usePinServersSetting({ client, userId: USER_ID }),
    })
    expect(result.current.isShown).toBe(true)
    act(() => result.current.change(false))
    await waitFor(() =>
      expect(written).toEqual([{ showPinServers: false, dateFormat: DATE_FORMATS.dayFirst }]),
    )
    await waitFor(() => expect(result.current.isShown).toBe(false))
  })
})
