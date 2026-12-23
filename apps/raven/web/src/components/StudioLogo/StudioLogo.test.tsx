import { afterEach, describe, expect, it } from 'bun:test'
import { cleanup, fireEvent, screen } from '@testing-library/react'
import { StudioLogo } from '@/components/StudioLogo/StudioLogo'
import { useTheme } from '@/stores/theme'
import { studio } from '@/test/fixtures'
import { renderWithProviders } from '@/test/render'

const initialTheme = useTheme.getInitialState()

afterEach(() => {
  cleanup()
  useTheme.setState(initialTheme, true)
})

describe('StudioLogo', () => {
  it("draws the studio's logo, named for it", () => {
    renderWithProviders({ ui: <StudioLogo studio={studio()} className={undefined} /> })
    const logo = screen.getByRole('img', { name: 'Netflix' })
    expect(logo.getAttribute('src')).toContain('/netflix/')
    expect(logo.getAttribute('src')).toContain('v1')
  })

  it('sets the name of a studio with no logo, and of one whose logo does not load', () => {
    const { rerender } = renderWithProviders({
      ui: <StudioLogo studio={studio({ name: 'Pathé', logo: null })} className={undefined} />,
    })
    expect(screen.getByText('Pathé')).toBeInTheDocument()
    expect(screen.queryByRole('img')).toBeNull()
    rerender(<StudioLogo studio={studio()} className={undefined} />)
    fireEvent.error(screen.getByRole('img', { name: 'Netflix' }))
    expect(screen.getByText('Netflix')).toBeInTheDocument()
    expect(screen.queryByRole('img')).toBeNull()
  })

  it('says nothing of its own inside a link already named for the studio', () => {
    renderWithProviders({
      ui: <StudioLogo studio={studio({ logo: null })} className={undefined} isDecorative />,
    })
    expect(screen.getByText('Netflix')).toHaveAttribute('aria-hidden', 'true')
  })

  it('is drawn in ink on a light theme, where its place takes the theme', () => {
    useTheme.setState({ theme: 'patina' })
    renderWithProviders({
      ui: (
        <>
          <StudioLogo studio={studio()} className={undefined} isOnTheme />
          <StudioLogo studio={studio({ name: 'Hulu' })} className={undefined} />
        </>
      ),
    })
    expect(screen.getByRole('img', { name: 'Netflix' }).className).toContain('inked')
    expect(screen.getByRole('img', { name: 'Hulu' }).className).not.toContain('inked')
  })
})
