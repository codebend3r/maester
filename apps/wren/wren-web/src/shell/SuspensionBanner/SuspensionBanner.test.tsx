import { afterEach, describe, expect, it, spyOn } from 'bun:test'
import { cleanup, screen, waitFor } from '@testing-library/react'
import { DEFAULT_ADMIN_EMAIL, MEMBER_STATUSES } from '@raven/core'
import { KEY_PREFIXES } from '@raven/ui/headless'
import { SUSPENSION_COPY } from '@raven/wren'
import { api } from '@/lib/api'
import { SuspensionBanner } from '@/shell/SuspensionBanner/SuspensionBanner'
import { SIGNED_IN, readyConfig } from '@/test/authClient'
import { renderWithProviders, signedIn, testQueryClient } from '@/test/render'

const accountWith = (status: (typeof MEMBER_STATUSES)[keyof typeof MEMBER_STATUSES]) => ({
  id: SIGNED_IN.userId,
  email: 'listener@example.com',
  status,
  isOwner: false,
})

const ADMIN_EMAIL = 'owner@example.com'

describe('SuspensionBanner', () => {
  const getMe = spyOn(api, 'getMe')

  afterEach(() => {
    cleanup()
    getMe.mockReset()
  })

  type RenderBannerProps = {
    // The address the server's config names; left out, as an older server does.
    adminEmail?: string
  }

  const renderBanner = ({ adminEmail }: RenderBannerProps = {}) => {
    const client = testQueryClient()
    signedIn({ client })
    client.setQueryData(KEY_PREFIXES.authConfig, { ...readyConfig, adminEmail })
    return renderWithProviders({ ui: <SuspensionBanner />, authConfig: null, client })
  }

  const sentenceFor = (address: string) =>
    `${SUSPENSION_COPY.lead} ${SUSPENSION_COPY.ask} ${address} ${SUSPENSION_COPY.askEnd}`

  it("tells a suspended listener so, with a link to email the server's admin", async () => {
    getMe.mockResolvedValue(accountWith(MEMBER_STATUSES.suspended))
    renderBanner({ adminEmail: ADMIN_EMAIL })

    expect(
      await screen.findByRole('complementary', { name: SUSPENSION_COPY.label }),
    ).toHaveTextContent(sentenceFor(ADMIN_EMAIL))
    expect(screen.getByRole('link', { name: ADMIN_EMAIL })).toHaveAttribute(
      'href',
      `mailto:${ADMIN_EMAIL}`,
    )
  })

  it('links the default address when the server names none', async () => {
    getMe.mockResolvedValue(accountWith(MEMBER_STATUSES.suspended))
    renderBanner()

    expect(
      await screen.findByRole('complementary', { name: SUSPENSION_COPY.label }),
    ).toHaveTextContent(sentenceFor(DEFAULT_ADMIN_EMAIL))
    expect(screen.getByRole('link', { name: DEFAULT_ADMIN_EMAIL })).toHaveAttribute(
      'href',
      `mailto:${DEFAULT_ADMIN_EMAIL}`,
    )
  })

  it('shows nothing to an approved listener', async () => {
    getMe.mockResolvedValue(accountWith(MEMBER_STATUSES.approved))
    renderBanner()

    await waitFor(() => expect(getMe).toHaveBeenCalled())
    expect(screen.queryByRole('complementary')).toBeNull()
  })
})
