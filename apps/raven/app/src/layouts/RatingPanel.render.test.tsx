import { afterEach, describe, expect, it, jest } from '@jest/globals'
import { RATING_KINDS, RATING_SOURCES } from '@raven/core'
import { render, screen } from '@testing-library/react-native'
import { StyleSheet } from 'react-native'

import {
  RATING_PANEL_SIZES,
  RatingPanel,
  RowRatings,
  rowRatingsHeightOf,
} from '@/layouts/RatingPanel'
import { SIZES } from '@/theme/appTheme'

const PHONE_WIDTH = 390
const TABLET_WIDTH = 820

const mockWindowWidth = jest.fn(() => TABLET_WIDTH)

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWindowWidth(), height: 844, scale: 3, fontScale: 1 }),
}))

const RATINGS = [
  { source: RATING_SOURCES.tmdb, kind: RATING_KINDS.audience, value: 7, votes: 900 },
  { source: RATING_SOURCES.letterboxd, kind: RATING_KINDS.audience, value: 7.2, votes: null },
  { source: RATING_SOURCES.metacritic, kind: RATING_KINDS.critic, value: 6, votes: null },
  { source: RATING_SOURCES.imdb, kind: RATING_KINDS.audience, value: 6.4, votes: 1200 },
] as const

describe('RatingPanel', () => {
  it('shows every score in the web panel order, each read out with its scale and meaning', async () => {
    await render(<RatingPanel ratings={RATINGS} size={RATING_PANEL_SIZES.full} sizes={SIZES} />)
    expect(
      screen
        .getAllByLabelText(/^(Letterboxd|IMDb|Metacritic|TMDB):/)
        .map((cell) => cell.props.accessibilityLabel),
    ).toEqual([
      'Metacritic: 60 out of 100. Weighted critic score.',
      'Letterboxd: 3.6 out of 5. Average member rating.',
      'IMDb: 6.4 out of 10. Average user rating.',
      'TMDB: 7.0 out of 10. Average user rating.',
    ])
    expect(screen.getByText('Metascore')).toBeTruthy()
  })

  afterEach(() => {
    mockWindowWidth.mockReturnValue(TABLET_WIDTH)
  })

  // Each cell's own width rule, in the panel's order.
  const cellWidths = () =>
    screen.getAllByLabelText(/^(Letterboxd|IMDb|Metacritic|TMDB):/).map((cell) => {
      const { flex, width } = StyleSheet.flatten(cell.props.style)
      return { flex, width }
    })

  it.each([1, 2, 3])(
    'shares one line of a phone between %i scores, as equal cells',
    async (count) => {
      mockWindowWidth.mockReturnValue(PHONE_WIDTH)
      await render(
        <RatingPanel
          ratings={RATINGS.slice(0, count)}
          size={RATING_PANEL_SIZES.full}
          sizes={SIZES}
        />,
      )
      const panel = StyleSheet.flatten(screen.getByLabelText('Ratings').props.style)
      expect(panel.alignSelf).toBe('stretch')
      expect(panel.flexWrap).toBe('nowrap')
      expect(cellWidths()).toEqual(Array.from({ length: count }, () => ({ flex: 1 })))
    },
  )

  it('stands four scores two to a line on a phone', async () => {
    mockWindowWidth.mockReturnValue(PHONE_WIDTH)
    await render(<RatingPanel ratings={RATINGS} size={RATING_PANEL_SIZES.full} sizes={SIZES} />)
    const panel = StyleSheet.flatten(screen.getByLabelText('Ratings').props.style)
    expect(panel.flexWrap).toBe('wrap')
    expect(cellWidths()).toEqual(Array.from({ length: 4 }, () => ({ width: '50%' })))
  })

  it.each([1, 2, 3, 4])('is only as wide as its %i scores on a tablet or a TV', async (count) => {
    await render(
      <RatingPanel
        ratings={RATINGS.slice(0, count)}
        size={RATING_PANEL_SIZES.full}
        sizes={SIZES}
      />,
    )
    const panel = StyleSheet.flatten(screen.getByLabelText('Ratings').props.style)
    expect(panel.alignSelf).toBe('flex-start')
    expect(cellWidths()).toHaveLength(count)
    expect(cellWidths().every((cell) => cell.flex === undefined && cell.width === undefined)).toBe(
      true,
    )
  })

  it('draws nothing for a title with no score', async () => {
    await render(<RatingPanel ratings={[]} size={RATING_PANEL_SIZES.full} sizes={SIZES} />)
    expect(screen.queryByLabelText('Ratings')).toBeNull()
  })

  it('reads the same scores out at a row size', async () => {
    await render(<RowRatings card={{ ratings: RATINGS }} sizes={SIZES} />)
    expect(screen.getAllByLabelText(/^(Letterboxd|IMDb|Metacritic|TMDB):/)).toHaveLength(4)
  })

  it('draws no row panel for a movie with no score', async () => {
    await render(<RowRatings card={{}} sizes={SIZES} />)
    expect(screen.queryByLabelText('Ratings')).toBeNull()
  })
})

describe('rowRatingsHeightOf', () => {
  it('grows a row only when one of its cards has a score', () => {
    expect(rowRatingsHeightOf({ cards: [{}, { ratings: [] }], sizes: SIZES, fontScale: 1 })).toBe(0)
    expect(
      rowRatingsHeightOf({ cards: [{}, { ratings: RATINGS }], sizes: SIZES, fontScale: 1 }),
    ).toBeGreaterThan(0)
  })

  it('grows with the text size the viewer set', () => {
    const heightAt = (fontScale: number) =>
      rowRatingsHeightOf({ cards: [{ ratings: RATINGS }], sizes: SIZES, fontScale })
    expect(heightAt(1.5)).toBeGreaterThan(heightAt(1))
  })
})
