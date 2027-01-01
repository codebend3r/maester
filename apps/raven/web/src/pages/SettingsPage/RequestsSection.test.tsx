import { afterEach, describe, expect, it, spyOn } from 'bun:test'
import { cleanup, screen, within } from '@testing-library/react'
import { ITEM_TYPES, REQUEST_STATUSES, type TitleRequests } from '@raven/core'
import { api } from '@/lib/api'
import { RequestsSection } from '@/pages/SettingsPage/RequestsSection'
import { renderWithProviders } from '@/test/render'

const listRequests = spyOn(api, 'listRequests')

const REQUESTS: TitleRequests = {
  requests: [
    {
      type: ITEM_TYPES.movie,
      tmdbId: '1400336',
      title: 'Focker-in-Law',
      status: REQUEST_STATUSES.downloading,
      requestedAt: '2026-11-12T10:00:00.000Z',
      isMine: true,
      isHeld: false,
      libraryItemId: null,
    },
    {
      type: ITEM_TYPES.show,
      tmdbId: '10',
      title: 'The Bear',
      status: REQUEST_STATUSES.notDownloadable,
      requestedAt: '2026-11-11T10:00:00.000Z',
      isMine: true,
      isHeld: false,
      libraryItemId: null,
    },
    {
      type: ITEM_TYPES.movie,
      tmdbId: '2',
      title: 'Sinners',
      status: REQUEST_STATUSES.willDownload,
      requestedAt: '2026-11-10T10:00:00.000Z',
      isMine: false,
      isHeld: false,
      libraryItemId: null,
    },
  ],
  budget: { limit: 10, left: 8, nextAt: null, isUnlimited: false },
  kinds: { movie: true, show: true },
}

const openRequests = () => renderWithProviders({ ui: <RequestsSection /> })

describe('RequestsSection', () => {
  afterEach(() => {
    cleanup()
    listRequests.mockReset()
  })

  it("lists only the caller's own requests, each with its kind, time and status", async () => {
    listRequests.mockImplementation(async () => REQUESTS)
    openRequests()
    const list = await screen.findByRole('list', { name: 'Your requests' })
    const rows = within(list).getAllByRole('listitem')
    expect(rows).toHaveLength(2)
    const [focker, bear] = rows
    expect(within(focker!).getByRole('link', { name: 'Focker-in-Law' })).toHaveAttribute(
      'href',
      '/coming-soon/movie/1400336',
    )
    expect(within(focker!).getByText(/^Movie · /)).toBeInTheDocument()
    expect(within(focker!).getByText('Currently downloading')).toBeInTheDocument()
    expect(within(bear!).getByText(/^TV show · /)).toBeInTheDocument()
    expect(within(bear!).getByText('Tracked and ready')).toBeInTheDocument()
    expect(within(list).queryByText('Sinners')).toBeNull()
    expect(screen.getByText('8 of 10 requests left today')).toBeInTheDocument()
  })

  it('says so when the caller has requested nothing', async () => {
    listRequests.mockImplementation(async () => ({ ...REQUESTS, requests: [] }))
    openRequests()
    expect(await screen.findByText(/You have not requested anything yet/)).toBeInTheDocument()
    expect(screen.queryByRole('list')).toBeNull()
  })

  it('says why the requests could not be read', async () => {
    listRequests.mockImplementation(async () => {
      throw new Error('The server did not answer')
    })
    openRequests()
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not read your requests: The server did not answer',
    )
  })
})
