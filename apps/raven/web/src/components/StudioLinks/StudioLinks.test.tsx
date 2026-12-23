import { afterEach, describe, expect, it, spyOn } from 'bun:test'
import { screen, within } from '@testing-library/react'
import type { StudioMark } from '@raven/core'
import { AlsoFromStudio, MoreFromStudio } from '@/components/StudioLinks/StudioLinks'
import { api } from '@/lib/api'
import { itemSummary, matchedMovie, showEntry, studio } from '@/test/fixtures'
import { renderWithProviders } from '@/test/render'

const HBO = studio({ key: 'hbo', name: 'HBO' })
const NETFLIX = studio()

const movieOf = (id: number) =>
  matchedMovie({ id, item: itemSummary({ id: id * 10, title: `Movie ${id}` }) })

describe('a title and its studio', () => {
  const get = spyOn(api, 'getStudio')

  afterEach(() => get.mockReset())

  type OpenProps = { studios: StudioMark[]; from?: StudioMark }

  const open = ({ studios, from }: OpenProps) => {
    get.mockImplementation(async () => ({
      studio: HBO,
      shows: [showEntry()],
      movies: Array.from({ length: 9 }, (_, index) => movieOf(index + 1)),
    }))
    const details = { id: 10, studios }
    renderWithProviders({
      ui: (
        <>
          <MoreFromStudio details={details} />
          <AlsoFromStudio details={details} />
        </>
      ),
      route: '/movies/10',
      state: from && { fromStudio: from },
    })
  }

  it('leads to its first studio, and shows a few of its other titles', async () => {
    open({ studios: [HBO, NETFLIX] })
    expect(screen.getByRole('link', { name: 'More from HBO' })).toHaveAttribute(
      'href',
      '/studios/hbo',
    )
    const row = await screen.findByRole('region', { name: 'Also from HBO' })
    expect(within(row).getAllByRole('listitem')).toHaveLength(8)
    expect(within(row).queryByRole('link', { name: /Movie 1$/ })).toBeNull()
  })

  it('speaks of the studio it was opened from when that is one of its own', () => {
    open({ studios: [HBO, NETFLIX], from: NETFLIX })
    expect(screen.getByRole('link', { name: 'More from Netflix' })).toBeInTheDocument()
  })

  it('says nothing for a title with no studio known', () => {
    open({ studios: [] })
    expect(screen.queryByRole('link')).toBeNull()
    expect(get).not.toHaveBeenCalled()
  })
})
