import { afterEach, describe, expect, it } from 'bun:test'
import { QueryClient, type QueryKey } from '@tanstack/react-query'
import { AUTH_CONFIG_STATES, DEFAULT_SERVER_ORIGIN, MEDIA_ORIGIN_KINDS } from '@raven/core'
import { followActiveServer } from '@/lib/followActiveServer'
import { KEY_PREFIXES } from '@/query/keys'
import { libraryPinsQuery, serverLibrariesQuery } from '@/query/accountQueries'
import { useActiveServer } from '@/stores/activeServer'
import { useMediaOrigin } from '@/stores/mediaOrigin'
import { MELEYS } from '@/test/fixtures'
import { api } from '@/test/api'

// The account's own rows, held under plain keys so a test may put anything there.
const PINS_KEY: QueryKey = libraryPinsQuery({ client: null, userId: 'account-1' }).queryKey
const THEIR_LIBRARIES_KEY: QueryKey = serverLibrariesQuery({
  serverId: MELEYS.serverId,
  api,
}).queryKey

const stops: Array<() => void> = []

afterEach(() => stops.splice(0).forEach((stop) => stop()))

type FollowProps = { apiOrigin?: string; onSwitch?: () => void }

const follow = ({ apiOrigin = '', onSwitch }: FollowProps = {}) => {
  const queryClient = new QueryClient()
  queryClient.setQueryData(KEY_PREFIXES.libraries, ['home libraries'])
  queryClient.setQueryData(KEY_PREFIXES.authConfig, { state: AUTH_CONFIG_STATES.off })
  queryClient.setQueryData(PINS_KEY, ['a pin'])
  queryClient.setQueryData(THEIR_LIBRARIES_KEY, ['their libraries'])
  stops.push(followActiveServer({ queryClient, apiOrigin, onSwitch }))
  return queryClient
}

describe('followActiveServer', () => {
  it("plays from the page's own address at home, or the proxied server's origin", () => {
    follow()
    expect(useMediaOrigin.getState().pick).toBeNull()
    stops.splice(0).forEach((stop) => stop())
    follow({ apiOrigin: DEFAULT_SERVER_ORIGIN })
    expect(useMediaOrigin.getState().pick?.origin ?? null).toEqual({
      kind: MEDIA_ORIGIN_KINDS.public,
      url: DEFAULT_SERVER_ORIGIN,
    })
  })

  it("empties the last server's answers on a switch, keeping the account's own and the home config", () => {
    const switches: string[] = []
    const queryClient = follow({ onSwitch: () => switches.push('switched') })
    useActiveServer.getState().choose(MELEYS)
    expect(queryClient.getQueryData(KEY_PREFIXES.libraries)).toBeUndefined()
    expect(queryClient.getQueryData(KEY_PREFIXES.authConfig)).toEqual({
      state: AUTH_CONFIG_STATES.off,
    })
    expect(queryClient.getQueryData(PINS_KEY)).toEqual(['a pin'])
    expect(queryClient.getQueryData(THEIR_LIBRARIES_KEY)).toEqual(['their libraries'])
    expect(switches).toEqual(['switched'])
  })

  it("plays another server's media from its own origin, and home's again on the way back", () => {
    follow({ apiOrigin: DEFAULT_SERVER_ORIGIN })
    useActiveServer.getState().choose(MELEYS)
    expect(useMediaOrigin.getState().pick?.origin ?? null).toEqual({
      kind: MEDIA_ORIGIN_KINDS.public,
      url: MELEYS.origin,
    })
    useActiveServer.getState().choose(null)
    expect(useMediaOrigin.getState().pick?.origin?.url ?? null).toBe(DEFAULT_SERVER_ORIGIN)
  })

  it('leaves the cache alone when the same server is chosen again', () => {
    const switches: string[] = []
    const queryClient = follow({ onSwitch: () => switches.push('switched') })
    useActiveServer.getState().choose(null)
    useActiveServer.getState().choose({ ...MELEYS })
    queryClient.setQueryData(KEY_PREFIXES.libraries, ['meleys libraries'])
    useActiveServer.getState().choose({ ...MELEYS })
    expect(queryClient.getQueryData(KEY_PREFIXES.libraries)).toEqual(['meleys libraries'])
    expect(switches).toEqual(['switched'])
  })

  it('stops following once told', () => {
    const queryClient = follow()
    stops.splice(0).forEach((stop) => stop())
    useActiveServer.getState().choose(MELEYS)
    expect(queryClient.getQueryData(KEY_PREFIXES.libraries)).toEqual(['home libraries'])
  })
})
