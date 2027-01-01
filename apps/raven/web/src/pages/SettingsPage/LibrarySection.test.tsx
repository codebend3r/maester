import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test'
import { cleanup, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  DEFAULT_DISPLAY_SETTINGS,
  type PlaybackSettings,
  SCAN_KINDS,
  SCAN_STATES,
} from '@raven/core'
import { api } from '@/lib/api'
import { LibrarySection } from '@/pages/SettingsPage/LibrarySection'
import { library } from '@/test/fixtures'
import { DEFAULT_PLAYBACK_STATE, renderWithProviders } from '@/test/render'
import { settingGroup } from '@/test/settingRows'

const spies = {
  libraries: spyOn(api, 'listLibraries'),
  cancelFull: spyOn(api, 'cancelScan'),
  cancelQuick: spyOn(api, 'cancelQuickScan'),
  cancelRatings: spyOn(api, 'cancelLibraryRatings'),
  playback: spyOn(api, 'getPlaybackSettings'),
  setPlayback: spyOn(api, 'setPlaybackSettings'),
  display: spyOn(api, 'getDisplaySettings'),
  setDisplay: spyOn(api, 'setDisplaySettings'),
}

beforeEach(() => {
  spies.libraries.mockImplementation(async () => [library()])
  spies.playback.mockImplementation(async () => DEFAULT_PLAYBACK_STATE)
  spies.display.mockImplementation(async () => DEFAULT_DISPLAY_SETTINGS)
})

afterEach(() => {
  cleanup()
  Object.values(spies).forEach((spy) => spy.mockReset())
})

const renderLibrary = () => renderWithProviders({ ui: <LibrarySection /> })

// What a row shows at its end, by the library it is for.
const workOf = (name: string) =>
  screen
    .getAllByText(name)
    .map((label) => label.parentElement?.nextElementSibling?.textContent ?? null)

describe('Titles and markers', () => {
  it('shows movie titles as logos, and spells them out once Text is chosen', async () => {
    spies.setDisplay.mockImplementation(async (change) => ({
      ...DEFAULT_DISPLAY_SETTINGS,
      ...change,
    }))
    renderLibrary()
    expect(screen.getByRole('radio', { name: 'Logo' })).toBeChecked()
    await userEvent.click(screen.getByRole('radio', { name: 'Text' }))
    await waitFor(() => expect(spies.setDisplay).toHaveBeenCalledWith({ titles: 'text' }))
  })

  it('stops finding intros once the admin turns it off', async () => {
    spies.setPlayback.mockImplementation(async (change: Partial<PlaybackSettings>) => ({
      ...DEFAULT_PLAYBACK_STATE,
      settings: { ...DEFAULT_PLAYBACK_STATE.settings, ...change },
    }))
    renderLibrary()
    const markers = screen.getByRole('switch', { name: 'Find intros and credits' })
    expect(markers).toBeChecked()
    await userEvent.click(markers)
    await waitFor(() => expect(spies.setPlayback).toHaveBeenCalledWith({ detectMarkers: false }))
  })

  it('puts a choice back when it cannot be saved, and says why', async () => {
    spies.setDisplay.mockRejectedValue(new Error('The server is away.'))
    renderLibrary()
    await userEvent.click(screen.getByRole('radio', { name: 'Text' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not save: The server is away.',
    )
    expect(screen.getByRole('radio', { name: 'Logo' })).toBeChecked()
  })
})

describe('Scans', () => {
  it('shows running work and cancels only that work', async () => {
    let libraries = [
      library({ id: 1, name: 'Films', scan: { ...library().scan, state: SCAN_STATES.indexing } }),
      library({
        id: 2,
        name: 'Series',
        scan: { ...library().scan, kind: SCAN_KINDS.quick, state: SCAN_STATES.walking },
        ratingsRefresh: {
          state: 'running',
          done: 0,
          total: 2,
          startedAt: '2026-11-01T00:00:00.000Z',
        },
      }),
      library({ id: 3, name: 'Idle' }),
    ]
    spies.libraries.mockImplementation(async () => libraries)
    spies.cancelFull.mockImplementation(async () => {
      libraries = libraries.map((entry) =>
        entry.id === 1
          ? library({ ...entry, scan: { ...entry.scan, state: SCAN_STATES.idle } })
          : entry,
      )
      return library()
    })
    spies.cancelQuick.mockImplementation(async () => {
      libraries = libraries.map((entry) =>
        entry.id === 2
          ? library({ ...entry, scan: { ...entry.scan, state: SCAN_STATES.idle } })
          : entry,
      )
      return library()
    })
    spies.cancelRatings.mockImplementation(async () => {
      libraries = libraries.map((entry) =>
        entry.id === 2
          ? library({ ...entry, ratingsRefresh: { state: 'idle', finishedAt: null } })
          : entry,
      )
      return library()
    })
    renderLibrary()

    await screen.findByText('Films')
    expect(workOf('Films')).toEqual(['Full scan running'])
    expect(workOf('Series')).toEqual(['Quick scan running', 'Updating ratings'])
    expect(screen.queryByText('Idle')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Cancel all' }))
    await waitFor(() => {
      expect(spies.cancelFull).toHaveBeenCalledWith(1)
      expect(spies.cancelQuick).toHaveBeenCalledWith(2)
      expect(spies.cancelRatings).toHaveBeenCalledWith(2)
      expect(screen.getByRole('button', { name: 'Cancel all' })).toBeDisabled()
    })
    expect(screen.getByText('No scan is running.')).toBeInTheDocument()
  })

  it('disables cancellation when nothing is running', async () => {
    renderLibrary()
    expect(await screen.findByRole('button', { name: 'Cancel all' })).toBeDisabled()
  })

  it('shows a read failure without a cancel control', async () => {
    spies.libraries.mockRejectedValue(new Error('Server unavailable'))
    renderLibrary()
    expect(await screen.findByRole('alert')).toHaveTextContent('Server unavailable')
    expect(settingGroup('Scans')).not.toHaveTextContent('Cancel all')
  })
})
