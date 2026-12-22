import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { fireEvent, render, screen } from '@testing-library/react-native'
import { StyleSheet } from 'react-native'

import { BingePanels } from '@/layouts/BingePanel.focus'
import type { BingeCard } from '@/queries/bingeCards'
import { CARD_SHAPES, CARD_SUBJECTS } from '@/queries/cards'
import { ROUTE_TARGETS, type RouteTarget } from '@/routes'
import type * as NavigationFocus from '@/test/navigationFocus'
import { focusRequested, resetTestScreen } from '@/test/navigationFocus'

jest.mock(
  'expo-router',
  () => jest.requireActual<typeof NavigationFocus>('@/test/navigationFocus').navigationFocusMocks,
)
jest.mock(
  '@/layouts/tvFocus',
  () => jest.requireActual<typeof NavigationFocus>('@/test/navigationFocus').tvFocusMocks,
)

const card = (overrides: Partial<BingeCard>): BingeCard => ({
  key: 'binge:4',
  title: 'Severance',
  line: null,
  shape: CARD_SHAPES.wide,
  picture: null,
  progress: 0,
  logo: null,
  subject: { kind: CARD_SUBJECTS.item, itemId: 4 },
  check: null,
  target: { kind: ROUTE_TARGETS.play, mediaId: 70, at: 0 },
  meta: '2022 · 50m',
  episodeCode: 'S01E02',
  episodeLine: 'S01E02 · Half Loop',
  stars: 'Adam Scott, Britt Lower',
  synopsis: 'Mark leads a team of office workers whose memories have been split.',
  status: 'S01E02',
  page: { kind: ROUTE_TARGETS.item, itemId: 4, libraryId: null, fileId: null },
  poster: null,
  rowStatus: null,
  playLabel: null,
  seen: null,
  ...overrides,
})

const SEVERANCE = card({})

const SILO = card({
  key: 'binge:5',
  title: 'Silo',
  subject: { kind: CARD_SUBJECTS.item, itemId: 5 },
  target: { kind: ROUTE_TARGETS.play, mediaId: 71, at: 0 },
  episodeCode: 'S02E04',
  episodeLine: 'S02E04 · The Harmonium',
  synopsis: 'Juliette sets out to retrieve a suit.',
  progress: 0.4,
  status: '31m left',
})

const WIDTH = 1000

const onOpen = jest.fn<(target: RouteTarget) => void>()

const renderPanels = (cards: readonly BingeCard[]) =>
  render(<BingePanels cards={cards} isPreferred={false} onOpen={onOpen} width={WIDTH} />)

const widthOf = (title: string): unknown =>
  StyleSheet.flatten(screen.getByRole('button', { name: title }).props.style).width

beforeEach(() => {
  onOpen.mockClear()
})

describe('BingePanels', () => {
  it('opens the first show with all its facts and keeps the rest to their code and status', async () => {
    await renderPanels([SEVERANCE, SILO])
    expect(screen.getByText('S01E02 · Half Loop')).toBeTruthy()
    expect(screen.getByText(SEVERANCE.synopsis ?? '')).toBeTruthy()
    expect(screen.getByText('Starring Adam Scott, Britt Lower')).toBeTruthy()
    expect(screen.queryByText('S02E04 · The Harmonium')).toBeNull()
    expect(screen.getByText('S02E04')).toBeTruthy()
    expect(screen.getByText('31m left')).toBeTruthy()
  })

  it('opens the show the remote is on, and closes the one it left', async () => {
    await renderPanels([SEVERANCE, SILO])
    const wide = widthOf('Severance')
    const narrow = widthOf('Silo')
    await fireEvent(screen.getByRole('button', { name: 'Silo' }), 'focus')
    expect(screen.getByText('S02E04 · The Harmonium')).toBeTruthy()
    expect(screen.queryByText('S01E02 · Half Loop')).toBeNull()
    expect(widthOf('Silo')).toBe(wide)
    expect(widthOf('Severance')).toBe(narrow)
  })

  it('gives one show the whole width', async () => {
    await renderPanels([SEVERANCE])
    expect(widthOf('Severance')).toBe(WIDTH)
  })

  it('says a show has not been started, in place of its code a second time', async () => {
    await renderPanels([SEVERANCE])
    expect(screen.getByText('Not started')).toBeTruthy()
    expect(screen.queryByText('S01E02')).toBeNull()
  })

  it('plays the episode when a panel is pressed', async () => {
    await renderPanels([SEVERANCE, SILO])
    await fireEvent.press(screen.getByRole('button', { name: 'Silo' }))
    expect(onOpen).toHaveBeenCalledWith(SILO.target)
  })

  it('asks for the remote once drawn, on the first panel alone, only where the screen opens on it', async () => {
    resetTestScreen()
    const props = { cards: [SEVERANCE, SILO], onOpen: jest.fn(), width: WIDTH }
    await render(<BingePanels {...props} isPreferred={false} />)
    expect(focusRequested()).toHaveLength(0)
    await screen.unmount()
    await render(<BingePanels {...props} isPreferred />)
    expect(focusRequested()).toHaveLength(1)
  })
})
