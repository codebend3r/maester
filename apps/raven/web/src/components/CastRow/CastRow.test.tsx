import { describe, expect, it, spyOn } from 'bun:test'
import { fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CastRow } from '@/components/CastRow/CastRow'
import { itemDetails } from '@/test/fixtures'
import { renderWithProviders } from '@/test/render'

describe('CastRow', () => {
  it('shows photos where TMDB has them and initials where it does not', () => {
    const { container } = renderWithProviders({ ui: <CastRow credits={itemDetails().credits} /> })
    expect(screen.getByRole('heading', { name: 'Cast & Crew' })).toBeInTheDocument()
    expect(screen.getByText('Rudy / Director')).toBeInTheDocument()
    expect(container.querySelector('img')).toHaveAttribute('src', '/api/pictures/people/1/k1')
    expect(screen.getByRole('link', { name: /Mark Kimball/ })).toHaveAttribute(
      'href',
      '/people/1?credits=acting',
    )
    expect(screen.getByText('AO')).toBeInTheDocument()
  })

  it('shows initials in place of a photo that does not load', () => {
    const { container } = renderWithProviders({ ui: <CastRow credits={itemDetails().credits} /> })
    const photo = container.querySelector('img')
    if (photo === null) throw new Error('No photo to fail')
    fireEvent.error(photo)
    expect(screen.getByText('MK')).toBeInTheDocument()
  })

  it('scrolls a page at a time from its buttons, and takes focus to scroll by keyboard', async () => {
    renderWithProviders({ ui: <CastRow credits={itemDetails().credits} /> })
    const row = screen.getByRole('list', { name: 'Cast & Crew' })
    Object.defineProperty(row, 'clientWidth', { value: 800 })
    const scrolled: number[] = []
    spyOn(row, 'scrollBy').mockImplementation((options?: ScrollToOptions | number) => {
      if (typeof options === 'object') scrolled.push(options.left ?? 0)
    })
    await userEvent.click(screen.getByRole('button', { name: 'Later in the cast' }))
    await userEvent.click(screen.getByRole('button', { name: 'Earlier in the cast' }))
    expect(scrolled).toEqual([720, -720])
    expect(row).toHaveAttribute('tabindex', '0')
  })

  it('shows nothing without credits', () => {
    const { container } = renderWithProviders({ ui: <CastRow credits={[]} /> })
    expect(container.textContent).toBe('')
  })
})
