import { describe, expect, it } from 'bun:test'
import { screen } from '@testing-library/react'
import { useActiveServer } from '@raven/ui/headless'
import { LockedLibrary } from '@/components/LockedLibrary/LockedLibrary'
import { renderWithProviders } from '@/test/render'
import { MELEYS_ID, MELEYS_ORIGIN } from '@/test/servers'

describe('LockedLibrary', () => {
  it('gives the owner Unlock on the home server', () => {
    renderWithProviders({ ui: <LockedLibrary available /> })
    expect(screen.getByRole('heading', { name: 'This library is locked' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Unlock with PIN' })).toBeInTheDocument()
  })

  it("points the owner to the server's own page on another server, where a PIN cannot hold", () => {
    useActiveServer.getState().choose({ serverId: MELEYS_ID, origin: MELEYS_ORIGIN })
    renderWithProviders({ ui: <LockedLibrary available /> })
    expect(screen.queryByRole('button', { name: 'Unlock with PIN' })).toBeNull()
    expect(screen.getByText(/holds only on a server's own page/)).toBeInTheDocument()
  })

  it('only says it is locked to anyone else', () => {
    renderWithProviders({ ui: <LockedLibrary available={false} /> })
    expect(screen.queryByRole('button')).toBeNull()
  })
})
