import { describe, expect, it, jest } from '@jest/globals'
import { fireEvent, render, screen, within } from '@testing-library/react-native'
import { DEFAULT_THEME } from '@raven/core'
import { MARK_TONES } from '@raven/ui/headless'
import { ActionSheetIOS, StyleSheet } from 'react-native'

import { ITEM_MARKS, ITEM_TEST_IDS, type ItemMark, MARK_TEST_IDS } from '@/layouts/itemKit'
import { TouchStatusPanel } from '@/layouts/StatusPanel.touch'
import { appThemeOf } from '@/theme/appTheme'
import { APP_ICONS } from '@/theme/icons'

const WATCHED: ItemMark = {
  kind: ITEM_MARKS.watched,
  caption: 'Watched',
  label: 'Mark show watched',
  icon: APP_ICONS.check,
  word: 'Some',
  tone: MARK_TONES.partial,
  progress: null,
  isOn: 'mixed',
  isDisabled: false,
  onPress: () => undefined,
}

const BINGE: ItemMark = {
  kind: ITEM_MARKS.binge,
  caption: 'Binging',
  label: 'Mark as binging',
  icon: APP_ICONS.popcorn,
  word: 'Off',
  tone: MARK_TONES.off,
  progress: null,
  isOn: false,
  isDisabled: false,
  onPress: () => undefined,
}

const FAVOURITE: ItemMark = {
  kind: ITEM_MARKS.favourite,
  caption: 'Favourite',
  label: 'Favourite',
  icon: APP_ICONS.heart,
  word: null,
  tone: MARK_TONES.on,
  progress: null,
  isOn: true,
  isDisabled: false,
  onPress: () => undefined,
}

const NO_RATING = { value: null, onChoose: () => undefined }

const { palette } = appThemeOf(DEFAULT_THEME)

// The colour a cell's word is set in.
const inkOf = (word: string) =>
  StyleSheet.flatten(screen.getByText(word, { includeHiddenElements: true }).props.style).color

describe('TouchStatusPanel', () => {
  it('draws each mark once, its value over its caption, called by what pressing it does', async () => {
    await render(
      <TouchStatusPanel isStacked marks={[WATCHED, BINGE, FAVOURITE]} rating={NO_RATING} />,
    )
    expect(screen.getByLabelText('Yours')).toBeTruthy()
    const rating = screen.getByRole('button', { name: 'Your rating: No rating' })
    expect(within(rating).getByText('Rate', { includeHiddenElements: true })).toBeTruthy()
    expect(within(rating).getByText('Your rating', { includeHiddenElements: true })).toBeTruthy()
    const watched = screen.getByRole('checkbox', { name: 'Mark show watched', checked: 'mixed' })
    expect(within(watched).getByText('Some', { includeHiddenElements: true })).toBeTruthy()
    expect(within(watched).getByText('Watched', { includeHiddenElements: true })).toBeTruthy()
    const binge = screen.getByRole('checkbox', { name: 'Mark as binging', checked: false })
    expect(within(binge).getByText('Off', { includeHiddenElements: true })).toBeTruthy()
    expect(within(binge).getByText('Binging', { includeHiddenElements: true })).toBeTruthy()
    const favourite = screen.getByRole('checkbox', { name: 'Favourite', checked: true })
    expect(within(favourite).getAllByText(/./, { includeHiddenElements: true })).toHaveLength(1)
  })

  it("keeps its captions and words from the screen reader, and says each word as the cell's value", async () => {
    await render(
      <TouchStatusPanel isStacked marks={[WATCHED, BINGE, FAVOURITE]} rating={NO_RATING} />,
    )
    expect(screen.queryByText('Watched')).toBeNull()
    expect(screen.queryByText('Some')).toBeNull()
    expect(screen.queryByText('Your rating')).toBeNull()
    const valueOf = (kind: keyof typeof MARK_TEST_IDS) =>
      screen.getByTestId(MARK_TEST_IDS[kind]).props.accessibilityValue?.text
    expect(valueOf(ITEM_MARKS.watched)).toBe('Some')
    expect(valueOf(ITEM_MARKS.binge)).toBe('Off')
    expect(valueOf(ITEM_MARKS.favourite)).toBeUndefined()
  })

  it('sets a mark that is on in the bright accent, one part way in the main ink and one off in the quiet ink', async () => {
    const all = { ...WATCHED, word: 'All', tone: MARK_TONES.on }
    await render(<TouchStatusPanel isStacked marks={[all, BINGE]} rating={null} />)
    expect(inkOf('All')).toBe(palette.played)
    expect(inkOf('Off')).toBe(palette.muted)
    expect(inkOf('Watched')).toBe(palette.soft)

    await render(<TouchStatusPanel isStacked marks={[WATCHED]} rating={null} />)
    expect(inkOf('Some')).toBe(palette.text)
  })

  it('says how far through a video in progress is, in the Watched mark', async () => {
    const spot = { ...WATCHED, label: 'Mark watched', word: '45%', progress: 0.45, isOn: false }
    await render(<TouchStatusPanel isStacked marks={[spot, FAVOURITE]} rating={NO_RATING} />)
    const watched = screen.getByTestId(MARK_TEST_IDS[ITEM_MARKS.watched])
    expect(within(watched).getByText('45%', { includeHiddenElements: true })).toBeTruthy()
    expect(inkOf('45%')).toBe(palette.text)
  })

  it('shows the rating as its number in the ring', async () => {
    await render(
      <TouchStatusPanel isStacked marks={[]} rating={{ value: 90, onChoose: () => undefined }} />,
    )
    const rating = screen.getByRole('button', { name: 'Your rating: 90 out of 100' })
    expect(within(rating).getByText('90', { includeHiddenElements: true })).toBeTruthy()
    expect(within(rating).queryByText('Rate', { includeHiddenElements: true })).toBeNull()
  })

  it('stands four marks two to a line across a phone, and three on one line', async () => {
    await render(
      <TouchStatusPanel isStacked marks={[WATCHED, BINGE, FAVOURITE]} rating={NO_RATING} />,
    )
    const four = screen.getByLabelText('Yours')
    expect(four.children).toHaveLength(2)

    await render(<TouchStatusPanel isStacked marks={[WATCHED, FAVOURITE]} rating={NO_RATING} />)
    expect(screen.getAllByLabelText('Yours').at(-1)?.children).toHaveLength(1)
  })

  it('keeps every mark on one line on a tablet', async () => {
    await render(
      <TouchStatusPanel isStacked={false} marks={[WATCHED, BINGE, FAVOURITE]} rating={NO_RATING} />,
    )
    expect(screen.getByLabelText('Yours').children).toHaveLength(1)
  })

  it('toggles a mark as its cell is pressed, and opens the rating picker from the ring', async () => {
    const onPress = jest.fn()
    const onChoose = jest.fn()
    jest
      .spyOn(ActionSheetIOS, 'showActionSheetWithOptions')
      .mockImplementation((options, done) => done(options.options.indexOf('85 out of 100')))
    await render(
      <TouchStatusPanel
        isStacked
        marks={[{ ...WATCHED, onPress }]}
        rating={{ value: null, onChoose }}
      />,
    )
    await fireEvent.press(screen.getByTestId(MARK_TEST_IDS[ITEM_MARKS.watched]))
    expect(onPress).toHaveBeenCalledTimes(1)

    await fireEvent.press(screen.getByTestId(ITEM_TEST_IDS.rating))
    expect(onChoose).toHaveBeenCalledWith(85)
  })

  it('draws nothing on a page with no mark', async () => {
    await render(<TouchStatusPanel isStacked marks={[]} rating={null} />)
    expect(screen.queryByLabelText('Yours')).toBeNull()
  })
})
