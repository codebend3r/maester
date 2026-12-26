import { afterEach, describe, expect, it, jest } from '@jest/globals'
import {
  RATING_KINDS,
  RATING_SOURCES,
  REQUESTS_COPY,
  type Rating,
  SHOWN_STATUSES,
  statusStandingOf,
} from '@raven/core'
import { render, screen, within } from '@testing-library/react-native'
import { StyleSheet } from 'react-native'

import { TV_CAPTION_SCALE, touchCaptionScaleOf } from '@/layouts/captionScales'
import { FocusCard, focusRowCaptionHeightOf } from '@/layouts/FocusCard'
import { stripHeightOf, stripRowsOf } from '@/layouts/RatingStrip'
import { TouchCard, touchRowCaptionHeightOf } from '@/layouts/TouchCard'
import { CARD_SHAPES, type ShelfCard } from '@/queries/cards'
import { releaseFactOf } from '@/queries/upcomingFacts'
import { ROUTE_TARGETS } from '@/routes'
import { cardNamed } from '@/test/cardNamed'
import type * as NavigationFocus from '@/test/navigationFocus'
import { COPPER_RATINGS } from '@/test/ratings'
import { RATING_COLOURS } from '@/theme/appTheme'

const mockFontScale = jest.fn(() => 1)

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 844, scale: 3, fontScale: mockFontScale() }),
}))
jest.mock(
  'expo-router',
  () => jest.requireActual<typeof NavigationFocus>('@/test/navigationFocus').navigationFocusMocks,
)
jest.mock(
  '@/layouts/tvFocus',
  () => jest.requireActual<typeof NavigationFocus>('@/test/navigationFocus').tvFocusMocks,
)

const TODAY = '2026-12-24'
const PHONE_CARD = 173

type CardOfProps = { ratings?: readonly Rating[]; released?: string | null }

const cardOf = ({ ratings = COPPER_RATINGS, released = '2026-11-24' }: CardOfProps): ShelfCard => ({
  key: 'movie:9104',
  title: 'Copper Season',
  line: null,
  shape: CARD_SHAPES.poster,
  picture: null,
  progress: 0,
  subject: null,
  check: null,
  logo: null,
  episode: null,
  resume: null,
  target: { kind: ROUTE_TARGETS.play, mediaId: 12, at: 0 },
  upcoming: {
    released: releaseFactOf({ released, today: TODAY }),
    ratings,
    notes: [REQUESTS_COPY.kinds.movie],
    standing: statusStandingOf(SHOWN_STATUSES.searching),
  },
})

const COPPER = cardOf({})
const NONE = cardOf({ ratings: [], released: null })

afterEach(() => {
  mockFontScale.mockReturnValue(1)
})

describe('a Requests poster under the thumb', () => {
  it('says its day, its scores with their short names, its kind and its request under its name', async () => {
    await render(<TouchCard card={COPPER} onPress={() => undefined} width={PHONE_CARD} />)
    const card = within(screen.getByRole('button', { name: cardNamed(COPPER.title) }))
    expect(card.getByText(REQUESTS_COPY.release.out)).toBeTruthy()
    expect(card.getAllByText(/^(Meta|LB|IMDb|TMDB)$/u).map((name) => name.children[0])).toEqual([
      'Meta',
      'LB',
      'IMDb',
      'TMDB',
    ])
    expect(card.getAllByText(/^[\d.]+$/u).map((figure) => figure.children[0])).toEqual([
      '81',
      '4.1',
      '7.8',
      '7.6',
    ])
    expect(card.getByText(REQUESTS_COPY.kinds.movie)).toBeTruthy()
    expect(card.getByText(REQUESTS_COPY.statuses.searching.label)).toBeTruthy()
  })

  it("fills each score's bar in its source's colour", async () => {
    await render(<TouchCard card={COPPER} onPress={() => undefined} width={PHONE_CARD} />)
    const fills = screen.container
      .queryAll((node) => typeof node.type === 'string')
      .map((node) => StyleSheet.flatten(node.props.style) ?? {})
      .filter(({ backgroundColor }) => Object.values(RATING_COLOURS).includes(backgroundColor))
    expect(fills.map(({ backgroundColor, width }) => [backgroundColor, width])).toEqual([
      [RATING_COLOURS[RATING_SOURCES.metacritic], '81%'],
      [RATING_COLOURS[RATING_SOURCES.letterboxd], '82%'],
      [RATING_COLOURS[RATING_SOURCES.imdb], '78%'],
      [RATING_COLOURS[RATING_SOURCES.tmdb], '76%'],
    ])
  })

  it('draws no strip for a title with no score, and says its day is not announced', async () => {
    await render(<TouchCard card={NONE} onPress={() => undefined} width={PHONE_CARD} />)
    expect(screen.queryByText('Meta')).toBeNull()
    expect(screen.getByText(REQUESTS_COPY.release.unannounced)).toBeTruthy()
  })

  it('makes a row taller by its strip, and no row of other cards', () => {
    const heightOf = (cells: readonly ShelfCard[]) =>
      touchRowCaptionHeightOf({ cells, width: PHONE_CARD, fontScale: 1 })
    expect(heightOf([NONE, COPPER])).toBe(heightOf([COPPER]))
    expect(heightOf([COPPER])).toBeGreaterThan(heightOf([NONE]))
    expect(heightOf([NONE])).toBeGreaterThan(heightOf([{ ...NONE, upcoming: undefined }]))
  })
})

describe('a Requests poster on a TV', () => {
  it('keeps the strip inside what the remote lands on, and its row as tall as both', async () => {
    await render(
      <FocusCard card={COPPER} isPreferred={false} onPress={() => undefined} width={232} />,
    )
    const card = screen.getByRole('button', { name: cardNamed(COPPER.title) })
    expect(within(card).getByText('Meta')).toBeTruthy()
    const heightOf = (cells: readonly ShelfCard[]) =>
      focusRowCaptionHeightOf({ cells, width: 232, fontScale: 1 })
    expect(heightOf([NONE, COPPER])).toBeGreaterThan(heightOf([NONE]))
  })
})

type LinesOfProps = { width: number; fontScale?: number; count?: number }

describe('stripRowsOf', () => {
  const { strip } = touchCaptionScaleOf(PHONE_CARD)
  const linesOf = ({ width, fontScale = 1, count = 4 }: LinesOfProps) =>
    stripRowsOf({
      ratings: COPPER_RATINGS.slice(0, count),
      width,
      scale: strip,
      fontScale,
    }).map((cells) => cells.map((cell) => cell.width))

  it('stands four across a phone’s card, each a quarter of it', () => {
    expect(linesOf({ width: PHONE_CARD })).toEqual([[42, 42, 42, 42]])
  })

  it('keeps the same quarter for fewer scores', () => {
    expect(linesOf({ width: PHONE_CARD, count: 1 })).toEqual([[42]])
  })

  it('stands them two by two on a narrow card, or with larger text', () => {
    expect(linesOf({ width: 140 })).toEqual([
      [69, 69],
      [69, 69],
    ])
    expect(linesOf({ width: PHONE_CARD, fontScale: 1.5 })).toHaveLength(2)
  })

  it('gives a third score a line of its own to fill', () => {
    expect(linesOf({ width: 140, count: 3 })).toEqual([[69, 69], [138]])
  })

  it('draws nothing, and takes no height, with no score', () => {
    const none = { ratings: [], width: PHONE_CARD, fontScale: 1 }
    expect(stripRowsOf({ ...none, scale: strip })).toEqual([])
    expect(stripHeightOf({ ...none, scale: TV_CAPTION_SCALE.strip })).toBe(0)
  })

  it('reads a Metascore of 100 as a whole number', async () => {
    const full = {
      source: RATING_SOURCES.metacritic,
      kind: RATING_KINDS.critic,
      value: 10,
      votes: null,
    }
    await render(
      <TouchCard card={cardOf({ ratings: [full] })} onPress={() => undefined} width={PHONE_CARD} />,
    )
    expect(screen.getByText('100')).toBeTruthy()
  })
})
