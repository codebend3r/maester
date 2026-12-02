import { describe, expect, it } from 'bun:test'
import { type AccountPreferences, DATE_FORMATS, DEFAULT_DATE_FORMAT } from '@raven/core'
import { QueryClient } from '@tanstack/react-query'
import { act, waitFor } from '@testing-library/react'
import { useDateFormat, useDateFormatSetting } from '@/query/useDateFormat'
import { renderQueryHook } from '@/test/renderQueryHook'

const USER_ID = '00000000-0000-4000-8000-000000000001'

type AccountOfProps = { kept: AccountPreferences; isRefusing?: boolean }

// An account's preferences as its database keeps them, and every row written to it.
const accountOf = ({ kept, isRefusing = false }: AccountOfProps) => {
  const written: AccountPreferences[] = []
  const client = {
    readPreferences: async () => written.at(-1) ?? kept,
    setPreferences: async (preferences: AccountPreferences) => {
      if (isRefusing) throw new Error('refused')
      written.push(preferences)
      return preferences
    },
  }
  return { client, written }
}

const freshClient = () =>
  new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })

const DAY_FIRST = { showPinServers: true, dateFormat: DATE_FORMATS.dayFirst }

describe('useDateFormat', () => {
  it("reads the account's format, the default until it is read and with no account", async () => {
    const { client } = accountOf({ kept: DAY_FIRST })
    const { result } = renderQueryHook({
      client: freshClient(),
      hook: () => useDateFormat({ client, userId: USER_ID }),
    })
    expect(result.current).toBe(DEFAULT_DATE_FORMAT)
    await waitFor(() => expect(result.current).toBe(DATE_FORMATS.dayFirst))

    const signedOut = renderQueryHook({
      client: freshClient(),
      hook: () => useDateFormat({ client: null, userId: null }),
    })
    expect(signedOut.result.current).toBe(DEFAULT_DATE_FORMAT)
  })
})

describe('useDateFormatSetting', () => {
  it("writes the format with the account's other choices as they are kept", async () => {
    const { client, written } = accountOf({ kept: DAY_FIRST })
    const { result } = renderQueryHook({
      client: freshClient(),
      hook: () => useDateFormatSetting({ client, userId: USER_ID }),
    })
    await waitFor(() => expect(result.current.format).toBe(DATE_FORMATS.dayFirst))
    expect(result.current.canChange).toBe(true)

    act(() => result.current.change(DATE_FORMATS.monthFirst))
    await waitFor(() =>
      expect(written).toEqual([{ showPinServers: true, dateFormat: DATE_FORMATS.monthFirst }]),
    )
    await waitFor(() => expect(result.current.format).toBe(DATE_FORMATS.monthFirst))
  })

  it('goes back to what is kept, and says so, when a change is refused', async () => {
    const { client } = accountOf({ kept: DAY_FIRST, isRefusing: true })
    const refusals: Error[] = []
    const { result } = renderQueryHook({
      client: freshClient(),
      hook: () =>
        useDateFormatSetting({
          client,
          userId: USER_ID,
          onError: (error) => {
            refusals.push(error)
          },
        }),
    })
    await waitFor(() => expect(result.current.format).toBe(DATE_FORMATS.dayFirst))

    act(() => result.current.change(DATE_FORMATS.monthFirst))
    await waitFor(() => expect(result.current.error?.message).toBe('refused'))
    expect(result.current.format).toBe(DATE_FORMATS.dayFirst)
    expect(refusals).toHaveLength(1)
  })

  it('has nothing to change with no one signed in', () => {
    const { result } = renderQueryHook({
      client: freshClient(),
      hook: () => useDateFormatSetting({ client: null, userId: null }),
    })
    expect(result.current.canChange).toBe(false)
  })
})
