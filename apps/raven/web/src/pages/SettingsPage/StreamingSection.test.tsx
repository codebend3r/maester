import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  DEFAULT_DISPLAY_SETTINGS,
  DEFAULT_PLAYBACK_SETTINGS,
  type DisplaySettings,
  type PlaybackSettingsState,
} from '@raven/core'
import { api } from '@/lib/api'
import { StreamingSection } from '@/pages/SettingsPage/StreamingSection'
import { held } from '@/test/held'
import { renderWithProviders } from '@/test/render'
import { choiceButton, pickChoice, settingGroup } from '@/test/settingRows'

const STATE: PlaybackSettingsState = {
  settings: DEFAULT_PLAYBACK_SETTINGS,
  effective: { encoder: 'videotoolbox', tonemapAvailable: true },
}

// Three settings moved off their defaults.
const CHANGED: PlaybackSettingsState = {
  ...STATE,
  settings: {
    ...DEFAULT_PLAYBACK_SETTINGS,
    transcoding: 'remuxOnly',
    quality: 'high',
    tonemap: false,
  },
}

const SERVER = 'Server conversion'
const BOTH = 'Remux and transcode'
const REMUX = 'Remux only'

describe('StreamingSection', () => {
  const spies = {
    get: spyOn(api, 'getPlaybackSettings'),
    set: spyOn(api, 'setPlaybackSettings'),
    getDisplay: spyOn(api, 'getDisplaySettings'),
    setDisplay: spyOn(api, 'setDisplaySettings'),
  }

  // Display settings start at their defaults and keep what the page saves.
  beforeEach(() => {
    const server: { display: DisplaySettings } = { display: DEFAULT_DISPLAY_SETTINGS }
    spies.getDisplay.mockImplementation(async () => server.display)
    spies.setDisplay.mockImplementation(async (change) => {
      server.display = { ...server.display, ...change }
      return server.display
    })
  })

  afterEach(() => {
    cleanup()
    Object.values(spies).forEach((spy) => spy.mockReset())
  })

  // Serves playback settings that start as `start` and change as the page saves them.
  const servePlayback = (start: PlaybackSettingsState) => {
    const server = { state: start }
    spies.get.mockImplementation(async () => server.state)
    spies.set.mockImplementation(async (change) => {
      server.state = { ...server.state, settings: { ...server.state.settings, ...change } }
      return server.state
    })
  }

  const renderStreaming = () =>
    renderWithProviders({ ui: <StreamingSection />, playback: null, display: null })

  const askToReset = async () =>
    userEvent.click(await screen.findByRole('button', { name: 'Reset server settings' }))

  it('shows each setting with its value and what the hardware comes to', async () => {
    servePlayback(STATE)
    renderStreaming()
    expect(await screen.findByRole('button', { name: `${SERVER} ${BOTH}` })).toBeEnabled()
    expect(screen.getByRole('radio', { name: 'When it can play' })).toBeChecked()
    const size = within(screen.getByRole('group', { name: 'Largest size' }))
    expect(size.getAllByRole('radio').map((radio) => radio.getAttribute('aria-label'))).toEqual([
      '720p',
      '1080p',
      '4K',
    ])
    expect(size.getByRole('radio', { name: '1080p' })).toBeChecked()
    expect(choiceButton({ label: 'Hardware acceleration', choice: 'Auto' })).toBeEnabled()
    expect(screen.getByRole('switch', { name: 'Convert HDR for SDR screens' })).toBeChecked()
    expect(screen.getByText('Encoding with VideoToolbox right now.')).toBeInTheDocument()
  })

  it("says so where the server can't convert HDR", async () => {
    servePlayback({ ...STATE, effective: { ...STATE.effective, tonemapAvailable: false } })
    renderStreaming()
    expect(
      await screen.findByText("This server can't convert HDR, so it is sent as it is."),
    ).toBeInTheDocument()
    const hdr = screen.getByRole('switch', { name: 'Convert HDR for SDR screens' })
    expect(hdr).toBeDisabled()
    expect(hdr).not.toBeChecked()
  })

  it('saves a choice as soon as it is picked', async () => {
    servePlayback(STATE)
    renderStreaming()
    await screen.findByRole('button', { name: `${SERVER} ${BOTH}` })
    await pickChoice({ label: SERVER, from: BOTH, choice: REMUX })
    await waitFor(() => expect(spies.set).toHaveBeenCalledWith({ transcoding: 'remuxOnly' }))
    expect(choiceButton({ label: SERVER, choice: REMUX })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('switch', { name: 'Convert HDR for SDR screens' }))
    await waitFor(() => expect(spies.set).toHaveBeenCalledWith({ tonemap: false }))
  })

  it('shows a choice at once, every setting still open while it saves', async () => {
    spies.get.mockImplementation(async () => STATE)
    spies.set.mockImplementation(() => held<PlaybackSettingsState>().promise)
    renderStreaming()
    await screen.findByRole('button', { name: `${SERVER} ${BOTH}` })
    await pickChoice({ label: SERVER, from: BOTH, choice: REMUX })
    await waitFor(() => expect(choiceButton({ label: SERVER, choice: REMUX })).toBeEnabled())
    expect(screen.getByRole('radio', { name: 'High' })).toBeEnabled()
  })

  it('puts a choice back when it cannot be saved, and says why', async () => {
    spies.get.mockImplementation(async () => STATE)
    spies.set.mockImplementation(async () => {
      throw new Error('The server is away.')
    })
    renderStreaming()
    await screen.findByRole('button', { name: `${SERVER} ${BOTH}` })
    await pickChoice({ label: SERVER, from: BOTH, choice: REMUX })
    expect(await screen.findByText('Could not save: The server is away.')).toBeInTheDocument()
    expect(choiceButton({ label: SERVER, choice: BOTH })).toBeInTheDocument()
  })

  it('puts every setting back to its default on a second click', async () => {
    servePlayback(CHANGED)
    renderStreaming()
    await askToReset()
    expect(spies.set).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Reset all' }))
    await waitFor(() => expect(spies.set).toHaveBeenCalledWith(DEFAULT_PLAYBACK_SETTINGS))
    expect(spies.setDisplay).toHaveBeenCalledWith(DEFAULT_DISPLAY_SETTINGS)
    expect(await screen.findByRole('button', { name: `${SERVER} ${BOTH}` })).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: 'Convert HDR for SDR screens' })).toBeChecked()
    expect(screen.getByRole('button', { name: 'Reset server settings' })).toBeDisabled()
    expect(screen.getByRole('status')).toHaveTextContent('Every setting is back to its default.')
  })

  it('reads both again when a reset lands on one and fails on the other, and says so by Reset', async () => {
    servePlayback(CHANGED)
    spies.setDisplay.mockImplementation(async () => {
      throw new Error('The server did not answer')
    })
    renderStreaming()
    await askToReset()
    await userEvent.click(screen.getByRole('button', { name: 'Reset all' }))
    expect(await within(settingGroup('Defaults')).findByRole('alert')).toHaveTextContent(
      'Could not reset: The server did not answer',
    )
    expect(within(settingGroup('Conversion')).queryByRole('alert')).toBeNull()
    await waitFor(() => expect(choiceButton({ label: SERVER, choice: BOTH })).toBeInTheDocument())
    expect(screen.getByRole('switch', { name: 'Convert HDR for SDR screens' })).toBeChecked()
  })

  it('keeps the settings when the reset is cancelled', async () => {
    servePlayback(CHANGED)
    renderStreaming()
    await askToReset()
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(spies.set).not.toHaveBeenCalled()
    expect(choiceButton({ label: SERVER, choice: REMUX })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Reset all' })).toBeNull()
  })

  it('has nothing to reset while every setting is at its default', async () => {
    servePlayback(STATE)
    renderStreaming()
    expect(await screen.findByRole('button', { name: 'Reset server settings' })).toBeDisabled()
    expect(screen.getByText('Everything is at its default.')).toBeInTheDocument()
  })

  it('stands in for the settings while they are read, and says why they could not be', async () => {
    spies.get.mockImplementation(() => held<PlaybackSettingsState>().promise)
    renderStreaming()
    expect(screen.getByText('Reading the settings')).toBeInTheDocument()
    cleanup()
    spies.get.mockRejectedValue(new Error('Server unavailable'))
    renderStreaming()
    expect(await screen.findByRole('alert')).toHaveTextContent('Server unavailable')
  })
})
