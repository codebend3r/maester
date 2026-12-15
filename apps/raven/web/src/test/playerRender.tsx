import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { PlaybackSettingsState } from '@raven/core'
import { type PlayerServices, usePlayerServices } from '@raven/ui/headless'
import { ravenQueries } from '@/lib/queries'
import { render } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { DEFAULT_PLAYBACK_STATE } from '@/test/render'

type RenderPlayerProps = {
  ui: ReactNode
  route?: string
  behind?: string[]
  playback?: PlaybackSettingsState | null
  // Set before the first render, as a host sets them; left out for a host the test renders itself.
  services?: PlayerServices
}

// The player's host requirements alone: a query cache, a router and its services in the store.
export const renderPlayer = ({
  ui,
  route = '/',
  behind = [],
  playback = DEFAULT_PLAYBACK_STATE,
  services,
}: RenderPlayerProps) => {
  if (services) usePlayerServices.setState({ services })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  if (playback) client.setQueryData(ravenQueries.playbackSettingsQuery.queryKey, playback)
  return {
    ...render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[...behind, route]} initialIndex={behind.length}>
          {ui}
        </MemoryRouter>
      </QueryClientProvider>,
    ),
    client,
  }
}
