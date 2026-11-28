import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'
import { DEFAULT_ADMIN_EMAIL, MEMBER_STATUSES, SUSPENSION_NOTICE } from '@raven/core'
import { ravenQueriesFor } from '@raven/ui/headless'
import { fireEvent, screen } from '@testing-library/react-native'
import { Linking } from 'react-native'

import { useAccountSession } from '@/account/session'
import { SuspensionBanner } from '@/account/SuspensionBanner'
import { type AdminServerState, OWNER, PLAYBACK, SIGNED_IN, adminApi } from '@/test/adminServer'
import { NAS } from '@/test/homeServer'
import { createScreenClient, renderScreen, untilIdle } from '@/test/renderScreen'

const ADMIN_EMAIL = 'owner@example.com'

const server: AdminServerState = { account: OWNER, playback: PLAYBACK, heard: [] }

const sentenceFor = (address: string) =>
  `${SUSPENSION_NOTICE.lead} ${SUSPENSION_NOTICE.ask} ${address} ${SUSPENSION_NOTICE.askEnd}`

const sessionFor = () => {
  const api = adminApi(server)(NAS)
  return { server: NAS, api, queries: ravenQueriesFor(api), useServerEvents: () => {} }
}

describe('the suspension banner', () => {
  let client = createScreenClient()

  afterEach(() => untilIdle(client))

  beforeEach(() => {
    client = createScreenClient()
    jest.restoreAllMocks()
    useAccountSession.setState({ session: SIGNED_IN })
    server.adminEmail = undefined
  })

  it("says a suspended account is suspended, and opens the server's address in the mail app", async () => {
    server.account = { ...OWNER, isOwner: false, status: MEMBER_STATUSES.suspended }
    server.adminEmail = ADMIN_EMAIL
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined)
    await renderScreen({ ui: <SuspensionBanner session={sessionFor()} />, client })

    expect(await screen.findByLabelText(sentenceFor(ADMIN_EMAIL))).toBeTruthy()
    fireEvent.press(screen.getByRole('link', { name: ADMIN_EMAIL }))
    expect(openURL).toHaveBeenCalledWith(`mailto:${ADMIN_EMAIL}`)
  })

  it('names the default address when the server names none', async () => {
    server.account = { ...OWNER, isOwner: false, status: MEMBER_STATUSES.suspended }
    await renderScreen({ ui: <SuspensionBanner session={sessionFor()} />, client })
    await untilIdle(client)

    expect(await screen.findByLabelText(sentenceFor(DEFAULT_ADMIN_EMAIL))).toBeTruthy()
    expect(screen.getByRole('link', { name: DEFAULT_ADMIN_EMAIL })).toBeTruthy()
  })

  it('shows nothing to an approved account', async () => {
    server.account = OWNER
    await renderScreen({ ui: <SuspensionBanner session={sessionFor()} />, client })
    await untilIdle(client)

    expect(screen.queryByLabelText(sentenceFor(DEFAULT_ADMIN_EMAIL))).toBeNull()
  })
})
