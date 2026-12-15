import { afterEach, describe, expect, it, spyOn } from 'bun:test'
import { cleanup, fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { USER_RATING_COPY } from '@/components/UserRating/copy'
import { UserRatingButton } from '@/components/UserRating/UserRatingButton'
import { api } from '@/lib/api'
import { itemDetails } from '@/test/fixtures'
import { renderWithProviders } from '@/test/render'

describe('UserRatingButton', () => {
  const set = spyOn(api, 'setItemRating')
  afterEach(() => {
    cleanup()
    set.mockReset()
  })

  it('offers Rate for a title with no rating, and saves the mark the slider is moved to', async () => {
    const item = itemDetails({ id: 7, title: 'Heat' })
    set.mockImplementation(async ({ rating }) => ({ ...item, userRating: rating }))
    renderWithProviders({ ui: <UserRatingButton item={item} /> })
    await userEvent.click(screen.getByRole('button', { name: USER_RATING_COPY.rate }))
    const slider = screen.getByRole('slider', { name: USER_RATING_COPY.score })
    expect(slider).toHaveValue('50')
    expect(screen.queryByRole('button', { name: USER_RATING_COPY.remove })).toBeNull()
    fireEvent.change(slider, { target: { value: '87' } })
    expect(slider).toHaveAttribute('aria-valuetext', USER_RATING_COPY.scoreSaid(87))
    await userEvent.click(screen.getByRole('button', { name: USER_RATING_COPY.save }))
    expect(set).toHaveBeenCalledWith({ id: 7, rating: 87 })
  })

  it('says the rating a title has, keeps a typed one inside 0 to 100, and takes it back', async () => {
    const item = itemDetails({ id: 7, title: 'Heat', userRating: 64 })
    set.mockImplementation(async ({ rating }) => ({ ...item, userRating: rating }))
    renderWithProviders({ ui: <UserRatingButton item={item} /> })
    await userEvent.click(screen.getByRole('button', { name: USER_RATING_COPY.rated(64) }))
    const box = screen.getByRole('spinbutton', { name: USER_RATING_COPY.score })
    expect(box).toHaveValue(64)
    fireEvent.change(box, { target: { value: '250' } })
    expect(box).toHaveValue(100)
    await userEvent.click(screen.getByRole('button', { name: USER_RATING_COPY.remove }))
    expect(set).toHaveBeenCalledWith({ id: 7, rating: null })
  })

  it("shows the mark alone in a header's panel, and Rate while there is none, named in full either way", () => {
    const rated = itemDetails({ id: 7, title: 'Heat', userRating: 64 })
    renderWithProviders({ ui: <UserRatingButton item={rated} isCompact /> })
    expect(screen.getByRole('button', { name: USER_RATING_COPY.rated(64) })).toHaveTextContent(
      /^64$/u,
    )
    cleanup()
    renderWithProviders({ ui: <UserRatingButton item={itemDetails({ id: 8 })} isCompact /> })
    expect(screen.getByRole('button', { name: USER_RATING_COPY.rate })).toHaveTextContent(
      USER_RATING_COPY.rate,
    )
  })
})
