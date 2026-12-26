import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test'
import {
  DESKTOP_REQUESTS,
  DOWNLOAD_KINDS,
  DOWNLOAD_STATUS_KINDS,
  type DownloadView,
  LIBRARY_DOWNLOADS_SORTS,
} from '@raven/core'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { api } from '@/lib/api'
import { useDownloadsSort } from '@/stores/downloadsSort'
import { asDesktop, DL_2, DL_3, downloadsMain, GB, sentOfType, viewOf } from '@/test/desktop'
import { library, libraryCounts, metadataHealth } from '@/test/fixtures'
import { track } from '@/test/music'
import { renderLibraryPage } from '@/test/libraryPage'

const FILMS = { id: 2, name: 'Films', isPrivate: false }
const READY = { kind: DOWNLOAD_STATUS_KINDS.ready } as const

const EPISODE = viewOf({ library: FILMS, status: READY })

const COMING = viewOf({
  downloadId: DL_2,
  label: 'S01E02 Half Loop',
  group: { kind: DOWNLOAD_KINDS.season, key: 'show:4', title: 'Severance', order: 10_002 },
  status: { kind: DOWNLOAD_STATUS_KINDS.downloading, bytes: GB },
  library: FILMS,
})

const DUNE = viewOf({
  downloadId: DL_3,
  label: 'Dune',
  group: { kind: DOWNLOAD_KINDS.movie, key: 'movie:41', title: 'Dune', order: 0 },
  status: READY,
  library: FILMS,
})

const ELSEWHERE = viewOf({ library: { id: 9, name: 'Kids', isPrivate: false }, status: READY })

describe("a library's downloads", () => {
  const spies = {
    get: spyOn(api, 'getLibrary'),
    counts: spyOn(api, 'getLibraryCounts'),
    lock: spyOn(api, 'getLock'),
    health: spyOn(api, 'getMetadataHealth'),
  }

  beforeEach(() => {
    useDownloadsSort.setState({ library: LIBRARY_DOWNLOADS_SORTS.newest })
    spies.get.mockImplementation(async () => library({ id: 2, name: 'Films' }))
    spies.counts.mockImplementation(async () => libraryCounts())
    spies.lock.mockImplementation(async () => ({ available: false, unlocked: false }))
    spies.health.mockImplementation(async () => metadataHealth())
  })

  afterEach(() => {
    cleanup()
    Object.values(spies).forEach((spy) => spy.mockReset())
  })

  const open = (downloads: DownloadView[]) => {
    const main = downloadsMain({ downloads })
    asDesktop(main)
    renderLibraryPage({ route: '/libraries/2/downloads' })
    return main
  }

  const menu = async () => within(await screen.findByRole('navigation', { name: 'Sections' }))

  it('has its own entry in the library menu, counting its files alone', async () => {
    open([EPISODE, COMING, DUNE, ELSEWHERE])
    const link = await (await menu()).findByRole('link', { name: /^Downloads/ })
    expect(link).toHaveAttribute('href', '/libraries/2/downloads')
    expect(link).toHaveTextContent('3')
    expect(await screen.findByText(/^3 downloads from Films/)).toBeInTheDocument()
  })

  it('shows what is on its way apart from the titles that are here', async () => {
    open([EPISODE, COMING, DUNE])
    const coming = within(await screen.findByRole('list', { name: 'On their way' }))
    expect(coming.getByText('S1.E2 Half Loop')).toBeInTheDocument()
    expect(coming.getByRole('button', { name: /Pause/ })).toBeInTheDocument()
    const here = within(screen.getByRole('list', { name: 'Downloaded' }))
    expect(here.getByRole('heading', { name: 'Dune' })).toBeInTheDocument()
    expect(here.getByText(/^Season 1 · 1 episode · /)).toBeInTheDocument()
    expect(here.getByText('S1.E1')).toBeInTheDocument()
  })

  it("gives an album's tracks their own numbers when only some of them are kept", async () => {
    const tracks = [
      { downloadId: DL_2, number: 3, label: 'Subterranean Homesick Alien' },
      { downloadId: DL_3, number: 7, label: 'Fitter Happier' },
    ]
    open(
      tracks.map(({ downloadId, number, label }) =>
        viewOf({
          downloadId,
          label,
          group: {
            kind: DOWNLOAD_KINDS.album,
            key: 'album:7',
            sourceId: 7,
            cover: { albumId: 7, coverVersion: 'cover-v1' },
            title: 'OK Computer',
            order: number,
          },
          status: READY,
          library: FILMS,
          track: track({ title: label, number }),
        }),
      ),
    )
    const here = within(await screen.findByRole('list', { name: 'Downloaded' }))
    expect(here.getByText('3')).toBeInTheDocument()
    expect(here.getByText('7')).toBeInTheDocument()
  })

  it('deletes a file only once the question is answered', async () => {
    const main = open([DUNE])
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: /^Delete.*Dune/ }))
    expect(sentOfType({ client: main, type: DESKTOP_REQUESTS.deleteDownload })).toEqual([])
    await user.click(screen.getByRole('button', { name: /^Delete/ }))
    await waitFor(() =>
      expect(sentOfType({ client: main, type: DESKTOP_REQUESTS.deleteDownload })).toMatchObject([
        { downloadId: DL_3 },
      ]),
    )
    const nothing = await screen.findByText(/^Nothing from Films is downloaded here/)
    // The button is gone with its file, so the focus is on the section rather than lost to the page.
    expect(document.activeElement).not.toBe(document.body)
    expect(document.activeElement).toContainElement(nothing)
  })

  it('says so when opened with nothing of the library downloaded', async () => {
    open([ELSEWHERE])
    expect(await screen.findByText(/^Nothing from Films is downloaded here/)).toBeInTheDocument()
  })
})
