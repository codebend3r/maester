import { describe, expect, it, spyOn } from 'bun:test'
import { waitFor } from '@testing-library/react'
import { ravenQueries } from '@/lib/queries'
import { api } from '@/lib/api'
import { KeepLibraryListings } from '@/lib/keepLibraryListings'
import { listingStore } from '@/lib/listingStore'
import { fakeAccount, readyConfig } from '@/test/authClient'
import { library, mediaItem } from '@/test/fixtures'
import { mediaIndexOf, mediaPageOf } from '@/test/listings'
import { renderWithProviders } from '@/test/render'

const listing = { libraryId: 1, search: '', sort: 'title', seed: 0 } as const

const stubs = () => ({
  read: spyOn(listingStore, 'read').mockResolvedValue(undefined),
  write: spyOn(listingStore, 'write').mockResolvedValue(undefined),
  index: spyOn(api, 'getMediaIndex').mockResolvedValue(mediaIndexOf({ items: [mediaItem()] })),
  page: spyOn(api, 'listMediaPage').mockResolvedValue(mediaPageOf({ items: [mediaItem()] })),
})

const restoreAll = (spies: ReturnType<typeof stubs>) =>
  Object.values(spies).forEach((spy) => spy.mockRestore())

const render = (options: Partial<Parameters<typeof renderWithProviders>[0]>) =>
  renderWithProviders({
    ui: (
      <KeepLibraryListings>
        <p>The app</p>
      </KeepLibraryListings>
    ),
    libraries: [library({ id: 1 })],
    ...options,
  })

describe('KeepLibraryListings', () => {
  it('puts back what was saved once the viewer is served, reading no library ahead of its page', async () => {
    const spies = stubs()
    const { getByText, client } = render({})
    expect(getByText('The app')).toBeInTheDocument()
    await waitFor(() => expect(spies.read).toHaveBeenCalled())
    // Long enough for an idle browser's background read, which no longer happens.
    await new Promise((resolve) => setTimeout(resolve, 200))
    expect(spies.index).not.toHaveBeenCalled()
    expect(spies.page).not.toHaveBeenCalled()
    expect(client.getQueryData(ravenQueries.mediaIndexQuery(listing).queryKey)).toBeUndefined()
    restoreAll(spies)
  })

  it('looks for the listings saved for the account that is signed in', async () => {
    const spies = stubs()
    render({ account: fakeAccount({ id: 'someone' }) })
    await waitFor(() => expect(spies.read).toHaveBeenCalledWith('someone'))
    restoreAll(spies)
  })

  it('waits while nobody is signed in', async () => {
    const spies = stubs()
    render({ authConfig: readyConfig })
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(spies.read).not.toHaveBeenCalled()
    expect(spies.index).not.toHaveBeenCalled()
    restoreAll(spies)
  })
})
