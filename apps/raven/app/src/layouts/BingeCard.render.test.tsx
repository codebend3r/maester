import { describe, expect, it, jest } from '@jest/globals'
import { RESOLUTIONS, wordPart } from '@raven/core'
import { fireEvent, render, screen } from '@testing-library/react-native'

import { BingeCardView } from '@/layouts/BingeCard.touch'
import { type BingeCard, bingeArtLabelOf } from '@/queries/bingeCards'
import { CARD_SHAPES, cardLabelOf } from '@/queries/cards'
import { ROUTE_TARGETS, type RouteTarget } from '@/routes'

const pageOf = (itemId: number): RouteTarget => ({
  kind: ROUTE_TARGETS.item,
  itemId,
  libraryId: null,
  fileId: null,
})

const SHOW_PAGE = pageOf(4)
const EPISODE_PAGE = pageOf(9)

const CARD: BingeCard = {
  key: 'show:4',
  title: 'Severance',
  line: null,
  shape: CARD_SHAPES.wide,
  picture: null,
  progress: 0.2,
  chips: [wordPart(RESOLUTIONS.uhd)],
  subject: null,
  check: null,
  target: EPISODE_PAGE,
  meta: '2022 · 54m',
  episodeCode: 'S01E02',
  episodeLine: 'S01E02 · Half Loop',
  stars: null,
  synopsis: null,
  status: '23m left',
  page: SHOW_PAGE,
  poster: null,
  rowStatus: null,
  playLabel: null,
  seen: null,
}

describe('BingeCardView', () => {
  it("plays from a press, and offers a screen reader the show's page as an action", async () => {
    const onOpen = jest.fn()
    await render(<BingeCardView card={CARD} height={220} onOpen={onOpen} width={360} />)

    const card = screen.getByRole('button', { name: cardLabelOf({ card: CARD }) })
    await fireEvent.press(card)
    expect(onOpen).toHaveBeenLastCalledWith(EPISODE_PAGE)

    const [action] = card.props.accessibilityActions
    expect(action.label).toBe(bingeArtLabelOf(CARD))
    await fireEvent(card, 'accessibilityAction', { nativeEvent: { actionName: action.name } })
    expect(onOpen).toHaveBeenLastCalledWith(SHOW_PAGE)
  })
})
