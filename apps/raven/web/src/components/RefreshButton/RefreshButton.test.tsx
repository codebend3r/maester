import { afterEach, describe, expect, it, spyOn } from 'bun:test'
import { act, cleanup, screen, waitFor } from '@testing-library/react'
import { QueryClient } from '@tanstack/react-query'
import userEvent from '@testing-library/user-event'
import type { ItemDetails } from '@raven/core'
import { useToasts } from '@raven/ui'
import { RefreshButton } from '@/components/RefreshButton/RefreshButton'
import { REFRESH_BUTTON_COPY } from '@/components/RefreshButton/copy'
import { api } from '@/lib/api'
import { itemQuery } from '@/lib/queries'
import { itemDetails } from '@/test/fixtures'
import { held } from '@/test/held'
import { renderWithProviders } from '@/test/render'

describe('RefreshButton', () => {
  const refresh = spyOn(api, 'refreshItem')
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })

  afterEach(() => {
    cleanup()
    client.clear()
    refresh.mockReset()
  })

  it('fetches the title again, waits while it does, and keeps what came back', async () => {
    const answer = held<ItemDetails>()
    const fresh = itemDetails({ id: 7, title: 'Fetched again' })
    refresh.mockImplementation(() => answer.promise)
    renderWithProviders({ ui: <RefreshButton itemId={7} />, client })
    await userEvent.click(screen.getByRole('button', { name: REFRESH_BUTTON_COPY.refresh }))
    expect(refresh).toHaveBeenCalledWith(7)
    expect(screen.getByRole('button', { name: REFRESH_BUTTON_COPY.refreshing })).toBeDisabled()
    await act(async () => answer.answer(fresh))
    expect(await screen.findByRole('button', { name: REFRESH_BUTTON_COPY.refresh })).toBeEnabled()
    expect(client.getQueryData(itemQuery(7).queryKey)).toEqual(fresh)
  })

  it('says why a refresh failed', async () => {
    refresh.mockImplementation(async () => {
      throw new Error('TMDB is away')
    })
    renderWithProviders({ ui: <RefreshButton itemId={7} />, client })
    await userEvent.click(screen.getByRole('button', { name: REFRESH_BUTTON_COPY.refresh }))
    await waitFor(() =>
      expect(useToasts.getState().toasts.map(({ message }) => message)).toEqual([
        REFRESH_BUTTON_COPY.couldNotRefresh('TMDB is away'),
      ]),
    )
  })
})
