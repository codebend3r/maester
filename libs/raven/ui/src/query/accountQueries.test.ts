import { describe, expect, it, mock } from 'bun:test'
import { QueryClient, skipToken } from '@tanstack/react-query'
import { type AccountPreferences, DATE_FORMATS, DEFAULT_ACCOUNT_PREFERENCES } from '@raven/core'
import {
  accountPreferencesQuery,
  accountServersQuery,
  libraryPinsQuery,
  profileQuery,
  serverNamesQuery,
} from '@/query/accountQueries'
import { afterPins, afterServersChanged } from '@/query/invalidate'
import { queryKeys } from '@/query/queryClient'

const SERVER_ID = '30000000-0000-4000-8000-000000000001'

const OWNER_PIN = { serverId: SERVER_ID, libraryId: 2, pinnedAt: '2026-11-28T10:00:00+00:00' }

const PREFERENCES: AccountPreferences = {
  showPinServers: false,
  dateFormat: DATE_FORMATS.dayFirst,
}

const client = {
  listServers: mock(async () => []),
  listPins: mock(async () => [OWNER_PIN]),
  listServerNames: mock(async () => [{ serverId: SERVER_ID, name: 'Vhagar' }]),
  readPreferences: mock(async () => PREFERENCES),
  readProfile: mock(async () => ({ username: 'ada_99', avatar: null })),
}

describe('the account queries', () => {
  it('wait while no one is signed in, or there is no client', () => {
    expect(serverNamesQuery({ client, userId: null }).queryFn).toBe(skipToken)
    expect(accountPreferencesQuery({ client: null, userId: 'account-1' }).queryFn).toBe(skipToken)
    expect(accountServersQuery({ client: null, userId: 'account-1' }).queryFn).toBe(skipToken)
    expect(libraryPinsQuery({ client, userId: null }).queryFn).toBe(skipToken)
    expect(profileQuery({ client, userId: null }).queryFn).toBe(skipToken)
  })

  it("read the owner's pins, which every account sees, under the viewer's own key", async () => {
    const queryClient = new QueryClient()
    const pins = libraryPinsQuery({ client, userId: 'member-1' })
    expect([...pins.queryKey]).toEqual(queryKeys.libraryPins('member-1'))
    expect(await queryClient.fetchQuery(pins)).toEqual([OWNER_PIN])
  })

  it('mark the pins stale once the owner pins or unpins, so the next read has the change', async () => {
    const queryClient = new QueryClient()
    const { queryKey } = libraryPinsQuery({ client, userId: 'owner-1' })
    queryClient.setQueryData(queryKey, [])
    await afterPins(queryClient)
    expect(queryClient.getQueryState(queryKey)?.isInvalidated ?? false).toBe(true)
  })

  it("read the account's profile under its own key", async () => {
    const queryClient = new QueryClient()
    const profile = profileQuery({ client, userId: 'account-1' })
    expect([...profile.queryKey]).toEqual(queryKeys.profile('account-1'))
    expect(await queryClient.fetchQuery(profile)).toEqual({ username: 'ada_99', avatar: null })
  })

  it("read the account's server names and preferences, the defaults standing until then", async () => {
    const queryClient = new QueryClient()
    expect(await queryClient.fetchQuery(serverNamesQuery({ client, userId: 'account-1' }))).toEqual(
      [{ serverId: SERVER_ID, name: 'Vhagar' }],
    )
    const preferences = accountPreferencesQuery({ client, userId: 'account-1' })
    expect(preferences.placeholderData).toEqual(DEFAULT_ACCOUNT_PREFERENCES)
    expect(await queryClient.fetchQuery(preferences)).toEqual(PREFERENCES)
  })

  it('read the names again when the servers change, and leave the preferences be', async () => {
    const queryClient = new QueryClient()
    const keys = [
      queryKeys.serverNames('account-1'),
      queryKeys.accountServers('account-1'),
      queryKeys.accountPreferences('account-1'),
    ]
    keys.forEach((key) => queryClient.setQueryData(key, []))
    const isStale = (index: number) =>
      queryClient.getQueryState(keys[index] ?? [])?.isInvalidated ?? false
    await afterServersChanged({ queryClient, userId: 'account-1' })
    expect([isStale(0), isStale(1), isStale(2)]).toEqual([true, true, false])
  })
})
