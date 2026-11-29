import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test'
import { type Account, ApiError, MEMBER_STATUSES } from '@raven/core'
import { LINK_COPY } from '@raven/wren'
import { QueryClient } from '@tanstack/react-query'
import { cleanup, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { accountDataFor } from '@/lib/accountData'
import { api } from '@/lib/api'
import { WREN_ROUTES } from '@/routes'
import { DeviceLink } from '@/screens/DeviceLink/DeviceLink'
import { SIGNED_IN, readyConfig } from '@/test/authClient'
import { renderWithProviders, signedIn } from '@/test/render'

const TV = 'Wren on your TV'
const HOME = 'Home page'
const SCANNED = `${WREN_ROUTES.link}?code=BCDF-GHJK`

const LISTENER: Account = {
  id: SIGNED_IN.userId,
  email: 'listener@example.com',
  status: MEMBER_STATUSES.approved,
  isOwner: false,
}

type RenderLinkProps = { route?: string }

/** The screen signed in, with Home beside it to land on. */
const renderLink = ({ route = SCANNED }: RenderLinkProps = {}) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  signedIn({ client })
  return renderWithProviders({
    ui: (
      <Routes>
        <Route element={<DeviceLink />} path={WREN_ROUTES.link} />
        <Route element={<p>{HOME}</p>} path={WREN_ROUTES.home} />
      </Routes>
    ),
    route,
    authConfig: null,
    client,
  })
}

type CameraProps = { getUserMedia: () => Promise<unknown> }

const withCamera = ({ getUserMedia }: CameraProps) =>
  Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia }, configurable: true })

describe('DeviceLink', () => {
  const getMe = spyOn(api, 'getMe')
  const request = spyOn(accountDataFor(readyConfig), 'deviceSignInRequest')
  const approve = spyOn(accountDataFor(readyConfig), 'approveDeviceSignIn')

  beforeEach(() => {
    getMe.mockResolvedValue(LISTENER)
    request.mockResolvedValue(TV)
    approve.mockResolvedValue(true)
  })

  afterEach(() => {
    cleanup()
    getMe.mockReset()
    request.mockReset()
    approve.mockReset()
    Object.defineProperty(navigator, 'mediaDevices', { value: undefined, configurable: true })
  })

  it('names the TV, the account and the code before anything is approved', async () => {
    renderLink()

    expect(await screen.findByRole('heading', { name: LINK_COPY.confirmTitle })).toBeVisible()
    expect(
      await screen.findByText(LINK_COPY.asks({ device: TV, email: LISTENER.email })),
    ).toBeVisible()
    expect(screen.getByText('BCDF-GHJK')).toBeVisible()
    expect(request).toHaveBeenCalledWith({ code: 'BCDFGHJK' })
    expect(approve).not.toHaveBeenCalled()
  })

  it('approves on one press, says the TV is signing in, and Done goes home', async () => {
    renderLink()
    await userEvent.click(await screen.findByRole('button', { name: LINK_COPY.approve }))

    expect(approve).toHaveBeenCalledWith({ code: 'BCDFGHJK' })
    expect(await screen.findByRole('heading', { name: LINK_COPY.approvedTitle })).toBeVisible()
    await userEvent.click(screen.getByRole('button', { name: LINK_COPY.done }))
    expect(await screen.findByText(HOME)).toBeVisible()
  })

  it('goes home without approving when it is not the listener’s TV', async () => {
    renderLink()
    await userEvent.click(await screen.findByRole('button', { name: LINK_COPY.notMine }))

    expect(await screen.findByText(HOME)).toBeVisible()
    expect(approve).not.toHaveBeenCalled()
  })

  it('asks for the code when the address has none, and takes it typed in any case', async () => {
    renderLink({ route: WREN_ROUTES.link })

    expect(await screen.findByText(LINK_COPY.enterNote)).toBeVisible()
    expect(screen.getByRole('button', { name: LINK_COPY.continue })).toBeDisabled()
    expect(screen.queryByRole('button', { name: LINK_COPY.scan })).toBeNull()

    await userEvent.type(screen.getByLabelText(LINK_COPY.code), 'bcdf ghjk')
    await userEvent.click(screen.getByRole('button', { name: LINK_COPY.continue }))

    expect(await screen.findByRole('heading', { name: LINK_COPY.confirmTitle })).toBeVisible()
    expect(request).toHaveBeenCalledWith({ code: 'BCDFGHJK' })
  })

  it('says a code that is not waiting is not, and asks for another', async () => {
    request.mockResolvedValue(null)
    renderLink()

    expect(await screen.findByRole('heading', { name: LINK_COPY.unknownTitle })).toBeVisible()
    expect(screen.getByLabelText(LINK_COPY.code)).toBeVisible()
  })

  it('says so when the code ran out between the look and the press', async () => {
    approve.mockResolvedValue(false)
    renderLink()
    await userEvent.click(await screen.findByRole('button', { name: LINK_COPY.approve }))

    expect(await screen.findByRole('heading', { name: LINK_COPY.unknownTitle })).toBeVisible()
  })

  it('offers to try again when the account database does not answer', async () => {
    request.mockRejectedValueOnce(new ApiError({ status: 503, message: 'Down' }))
    renderLink()

    await userEvent.click(await screen.findByRole('button', { name: LINK_COPY.tryAgain }))
    expect(await screen.findByRole('heading', { name: LINK_COPY.confirmTitle })).toBeVisible()
  })

  it('scans with the camera where there is one, and goes back to typing', async () => {
    withCamera({ getUserMedia: () => new Promise(() => undefined) })
    renderLink({ route: WREN_ROUTES.link })
    await userEvent.click(await screen.findByRole('button', { name: LINK_COPY.scan }))

    expect(await screen.findByText(LINK_COPY.starting)).toBeVisible()
    await userEvent.click(screen.getByRole('button', { name: LINK_COPY.typeInstead }))
    expect(await screen.findByLabelText(LINK_COPY.code)).toBeVisible()
  })

  it('says so when the camera is refused', async () => {
    withCamera({ getUserMedia: () => Promise.reject(new Error('NotAllowedError')) })
    renderLink({ route: WREN_ROUTES.link })
    await userEvent.click(await screen.findByRole('button', { name: LINK_COPY.scan }))

    expect(await screen.findByText(LINK_COPY.noCamera)).toBeVisible()
  })
})
