import { afterEach, describe, expect, it, spyOn } from 'bun:test'
import {
  DEFAULT_REMOTE_ACCESS_SETTINGS,
  REACHABILITY_PROBLEMS,
  REMOTE_ACCESS_STATES,
  type RemoteAccessState,
  type StreamQuality,
} from '@raven/core'
import { remoteLimitLabelOf } from '@raven/ui/headless'
import { cleanup, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { api } from '@/lib/api'
import { RemoteAccessSection } from '@/pages/SettingsPage/RemoteAccessSection'
import { renderWithProviders } from '@/test/render'
import { choiceButton, pickChoice } from '@/test/settingRows'

const read = spyOn(api, 'getRemoteAccess')
const save = spyOn(api, 'setRemoteAccess')

afterEach(() => {
  cleanup()
  read.mockReset()
  save.mockReset()
})

const OFF: RemoteAccessState = {
  settings: DEFAULT_REMOTE_ACCESS_SETTINGS,
  privateAddress: 'raven.home.example',
  publicOrigin: null,
  status: { state: REMOTE_ACCESS_STATES.disabled },
}

const CONFIGURED = {
  ...DEFAULT_REMOTE_ACCESS_SETTINGS,
  isEnabled: true,
  hostname: 'raven.example.synology.me',
  publicPort: 8443,
} as const

const SEEN = {
  publicAddress: '203.0.113.9',
  resolved: ['203.0.113.9'],
  checkedAt: '2026-11-04T18:00:00.000Z',
}

const REACHABLE: RemoteAccessState = {
  settings: CONFIGURED,
  privateAddress: 'raven.home.example',
  publicOrigin: 'https://raven.example.synology.me:8443',
  status: { state: REMOTE_ACCESS_STATES.reachable, isClientAddressForwarded: true, ...SEEN },
}

const PICKS = { high720: 'high720' } as const satisfies Partial<
  Record<StreamQuality, StreamQuality>
>

const renderSection = () => renderWithProviders({ ui: <RemoteAccessSection /> })

// The value a fact row shows, by the row's name.
const factOf = (name: string) => screen.getByText(name).parentElement?.nextElementSibling ?? null

describe('RemoteAccessSection', () => {
  it('says remote access is off and shows the way in, private first', async () => {
    read.mockResolvedValue(OFF)
    renderSection()
    expect(await screen.findByText('Remote access is off.')).toBeInTheDocument()
    expect(factOf('On your network')).toHaveTextContent(/^raven\.home\.example$/u)
    expect(factOf('From outside')).toHaveTextContent(/^Not known yet$/u)
    expect(choiceButton({ label: 'Stream limit', choice: 'Original (No limit)' })).toBeEnabled()
  })

  it('applies every field at once and shows what the check found', async () => {
    read.mockResolvedValue(OFF)
    save.mockResolvedValue(REACHABLE)
    renderSection()
    await userEvent.click(await screen.findByRole('switch', { name: 'Remote access' }))
    await userEvent.type(screen.getByLabelText('Public hostname'), ' Raven.Example.Synology.me ')
    await userEvent.type(screen.getByLabelText('Public port'), '8443')
    await userEvent.type(screen.getByLabelText('Upload speed (Mbps)'), '20')
    await pickChoice({
      label: 'Stream limit',
      from: 'Original (No limit)',
      choice: remoteLimitLabelOf(PICKS.high720),
    })
    expect(
      screen.getByText(
        'Remote streams are held to 720p HD (High), 4.0 Mb/s; your upload carries 5 at once.',
      ),
    ).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Apply and check' }))
    expect(save).toHaveBeenCalledWith({
      isEnabled: true,
      hostname: 'raven.example.synology.me',
      publicPort: 8443,
      privatePort: null,
      uploadMbps: 20,
      remoteLimit: PICKS.high720,
    })
    expect(await screen.findByText('Reachable from outside')).toBeInTheDocument()
    expect(screen.getByText('203.0.113.9:8443')).toBeInTheDocument()
    expect(screen.getByText('raven.home.example:8443')).toBeInTheDocument()
  })

  it('says why raven is not reachable, and checks again with no change', async () => {
    read.mockResolvedValue({
      ...REACHABLE,
      status: {
        state: REMOTE_ACCESS_STATES.unreachable,
        problem: REACHABILITY_PROBLEMS.timeout,
        ...SEEN,
      },
    })
    save.mockResolvedValue(REACHABLE)
    renderSection()
    expect(await screen.findByText('Not reachable outside your network')).toBeInTheDocument()
    expect(screen.getByText(/Nothing answered in time/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Check again' }))
    expect(save).toHaveBeenCalledWith({})
    await waitFor(() => expect(screen.getByText('Reachable from outside')).toBeInTheDocument())
  })

  it('warns when the reverse proxy forwards no client address', async () => {
    read.mockResolvedValue({
      ...REACHABLE,
      status: { state: REMOTE_ACCESS_STATES.reachable, isClientAddressForwarded: false, ...SEEN },
    })
    renderSection()
    expect(await screen.findByText(/Add an X-Forwarded-For header/)).toBeInTheDocument()
  })

  it('shows a refused change and a failed read', async () => {
    read.mockResolvedValue(OFF)
    save.mockRejectedValue(new Error('Each setting must be one of the values it takes.'))
    renderSection()
    await userEvent.click(await screen.findByRole('button', { name: 'Apply and check' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not save: Each setting must be one of the values it takes.',
    )
    cleanup()
    read.mockRejectedValue(new Error('Server unavailable'))
    renderSection()
    expect(await screen.findByRole('alert')).toHaveTextContent('Server unavailable')
  })
})
