import { afterEach, describe, expect, it, jest } from '@jest/globals'
import { DEFAULT_THEME } from '@raven/core'
import { MARK_TONES } from '@raven/ui/headless'
import { KEY_ACTIONS, LONG_PRESS_NAMES, REMOTE_KEYS } from '@raven/native/headless'
import { act, fireEvent, render, screen, within } from '@testing-library/react-native'
import { StyleSheet } from 'react-native'

import { ITEM_MARKS, ITEM_TEST_IDS, type ItemMark, MARK_TEST_IDS } from '@/layouts/itemKit'
import { FocusStatusPanel } from '@/layouts/StatusPanel.focus'
import { NATIVE_EVENTS } from '@/test/nativeEvents'
import type * as NavigationFocus from '@/test/navigationFocus'
import type * as RemoteModule from '@/test/tvRemote'
import { holdRemote, pressRemote } from '@/test/tvRemote'
import { appThemeOf } from '@/theme/appTheme'
import { APP_ICONS } from '@/theme/icons'

jest.mock(
  'expo-router',
  () => jest.requireActual<typeof NavigationFocus>('@/test/navigationFocus').navigationFocusMocks,
)
jest.mock(
  '@/layouts/tvFocus',
  () => jest.requireActual<typeof NavigationFocus>('@/test/navigationFocus').tvFocusMocks,
)
jest.mock('react-native/Libraries/Components/TV/TVEventHandler', () =>
  jest.requireActual<typeof RemoteModule>('@/test/tvRemote').tvEventHandlerMock(),
)

const WATCHED: ItemMark = {
  kind: ITEM_MARKS.watched,
  caption: 'Watched',
  label: 'Mark watched',
  icon: APP_ICONS.check,
  word: 'No',
  tone: MARK_TONES.off,
  progress: null,
  isOn: false,
  isDisabled: false,
  onPress: () => undefined,
}

const BINGE: ItemMark = {
  kind: ITEM_MARKS.binge,
  caption: 'Binging',
  label: 'Binging',
  icon: APP_ICONS.popcorn,
  word: 'On',
  tone: MARK_TONES.on,
  progress: null,
  isOn: true,
  isDisabled: false,
  onPress: () => undefined,
}

const FAVOURITE: ItemMark = {
  kind: ITEM_MARKS.favourite,
  caption: 'Favourite',
  label: 'Favourite',
  icon: APP_ICONS.heart,
  word: null,
  tone: MARK_TONES.off,
  progress: null,
  isOn: false,
  isDisabled: false,
  onPress: () => undefined,
}

const { palette } = appThemeOf(DEFAULT_THEME)

const NO_RATING = { value: null, onChoose: () => undefined }

// The colour a cell's word is set in.
const inkOf = (word: string) =>
  StyleSheet.flatten(screen.getByText(word, { includeHiddenElements: true }).props.style).color

// The figure the rating sheet shows now.
const figure = () => screen.getByRole('adjustable').props.accessibilityValue.now

describe('FocusStatusPanel', () => {
  afterEach(() => {
    jest.useRealTimers()
  })

  it('draws each mark as a cell the remote lands on, called by what selecting it does', async () => {
    await render(<FocusStatusPanel marks={[WATCHED, BINGE, FAVOURITE]} rating={NO_RATING} />)
    expect(screen.getByLabelText('Yours')).toBeTruthy()
    const rating = screen.getByRole('button', { name: 'Your rating: No rating' })
    expect(within(rating).getByText('Rate', { includeHiddenElements: true })).toBeTruthy()
    const watched = screen.getByRole('checkbox', { name: 'Mark watched', checked: false })
    expect(within(watched).getByText('No', { includeHiddenElements: true })).toBeTruthy()
    const binge = screen.getByRole('checkbox', { name: 'Binging', checked: true })
    expect(within(binge).getByText('On', { includeHiddenElements: true })).toBeTruthy()
    expect(screen.getByRole('checkbox', { name: 'Favourite', checked: false })).toBeTruthy()
    expect(inkOf('No')).toBe(palette.muted)
    expect(inkOf('On')).toBe(palette.played)
    expect(watched.props.accessibilityValue).toEqual({ text: 'No' })
    expect(binge.props.accessibilityValue).toEqual({ text: 'On' })
    expect(screen.queryByText('Watched')).toBeNull()
  })

  it('says Yes for a video watched, and how far through one in progress is', async () => {
    const watched = { ...WATCHED, label: 'Watched', word: 'Yes', tone: MARK_TONES.on, isOn: true }
    await render(<FocusStatusPanel marks={[watched]} rating={null} />)
    expect(inkOf('Yes')).toBe(palette.played)

    const spot = { ...WATCHED, word: '45%', tone: MARK_TONES.partial, progress: 0.45 }
    await render(<FocusStatusPanel marks={[spot]} rating={null} />)
    expect(inkOf('45%')).toBe(palette.text)
  })

  it('fills the cell the remote is on light, its words in the dark ink', async () => {
    await render(<FocusStatusPanel marks={[WATCHED]} rating={NO_RATING} />)
    const watched = screen.getByTestId(MARK_TEST_IDS[ITEM_MARKS.watched])
    await fireEvent(watched, NATIVE_EVENTS.focus)
    expect(
      StyleSheet.flatten(screen.getByTestId(MARK_TEST_IDS[ITEM_MARKS.watched]).props.style)
        .backgroundColor,
    ).toBe(palette.text)
    expect(inkOf('No')).toBe(palette.ground)
    expect(inkOf('Watched')).toBe(palette.ground)
  })

  it('toggles a mark as it is selected, and leaves one the list is full for faint', async () => {
    const onPress = jest.fn()
    const full = { ...BINGE, label: 'Mark as binging', word: 'Off', isOn: false, isDisabled: true }
    await render(<FocusStatusPanel marks={[{ ...WATCHED, onPress }, full]} rating={null} />)
    await fireEvent.press(screen.getByTestId(MARK_TEST_IDS[ITEM_MARKS.watched]))
    expect(onPress).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('checkbox', { name: 'Mark as binging', disabled: true })).toBeTruthy()
  })

  it('opens the rating sheet from Your rating, where left and right change it by one', async () => {
    const onChoose = jest.fn()
    await render(<FocusStatusPanel marks={[]} rating={{ value: 90, onChoose }} />)
    expect(
      within(screen.getByTestId(ITEM_TEST_IDS.rating)).getByText('90', {
        includeHiddenElements: true,
      }),
    ).toBeTruthy()
    await fireEvent.press(screen.getByTestId(ITEM_TEST_IDS.rating))

    expect(screen.getByText('/100')).toBeTruthy()
    expect(screen.getByText('Left and right change it by one. Hold to move faster.')).toBeTruthy()
    expect(figure()).toBe(90)

    await fireEvent(screen.getByRole('adjustable'), NATIVE_EVENTS.focus)
    await pressRemote({ key: REMOTE_KEYS.right })
    await pressRemote({ key: REMOTE_KEYS.right })
    await pressRemote({ key: REMOTE_KEYS.left })
    expect(figure()).toBe(91)

    await fireEvent.press(screen.getByRole('button', { name: 'Save rating' }))
    expect(onChoose).toHaveBeenCalledWith(91)
    expect(screen.queryByText('/100')).toBeNull()
  })

  it('saves the value shown when the figure is selected', async () => {
    const onChoose = jest.fn()
    await render(<FocusStatusPanel marks={[]} rating={{ value: 90, onChoose }} />)
    await fireEvent.press(screen.getByTestId(ITEM_TEST_IDS.rating))
    await fireEvent(screen.getByRole('adjustable'), NATIVE_EVENTS.focus)
    await pressRemote({ key: REMOTE_KEYS.left })
    await fireEvent.press(screen.getByRole('adjustable'))
    expect(onChoose).toHaveBeenCalledWith(89)
    expect(screen.queryByText('/100')).toBeNull()
  })

  it('leaves left and right to the buttons once the remote is off the figure', async () => {
    await render(<FocusStatusPanel marks={[]} rating={{ value: 90, onChoose: () => undefined }} />)
    await fireEvent.press(screen.getByTestId(ITEM_TEST_IDS.rating))
    await fireEvent(screen.getByRole('adjustable'), NATIVE_EVENTS.focus)
    await fireEvent(screen.getByRole('adjustable'), NATIVE_EVENTS.blur)
    await pressRemote({ key: REMOTE_KEYS.right })
    expect(figure()).toBe(90)
  })

  it('moves a held rating on until the key comes up, faster the longer it is held', async () => {
    jest.useFakeTimers()
    await render(<FocusStatusPanel marks={[]} rating={{ value: 20, onChoose: () => undefined }} />)
    await fireEvent.press(screen.getByTestId(ITEM_TEST_IDS.rating))
    await fireEvent(screen.getByRole('adjustable'), NATIVE_EVENTS.focus)

    await holdRemote({ key: LONG_PRESS_NAMES.longRight, eventKeyAction: KEY_ACTIONS.down })
    await act(async () => {
      jest.advanceTimersByTime(80 * 9)
    })
    expect(figure()).toBe(29)
    await act(async () => {
      jest.advanceTimersByTime(80 * 2)
    })
    expect(figure()).toBe(39)

    await holdRemote({ key: LONG_PRESS_NAMES.longRight, eventKeyAction: KEY_ACTIONS.up })
    await act(async () => {
      jest.advanceTimersByTime(80 * 5)
    })
    expect(figure()).toBe(39)
  })

  it('removes a rating the title has, and closes on Menu with nothing changed', async () => {
    const onChoose = jest.fn()
    await render(<FocusStatusPanel marks={[]} rating={{ value: 90, onChoose }} />)
    await fireEvent.press(screen.getByTestId(ITEM_TEST_IDS.rating))
    await fireEvent(screen.getByRole('adjustable'), NATIVE_EVENTS.requestClose)
    expect(screen.queryByText('/100')).toBeNull()
    expect(onChoose).not.toHaveBeenCalled()

    await fireEvent.press(screen.getByTestId(ITEM_TEST_IDS.rating))
    await fireEvent.press(screen.getByRole('button', { name: 'Remove rating' }))
    expect(onChoose).toHaveBeenCalledWith(null)
  })

  it('starts a title with no rating at the middle, with nothing to remove', async () => {
    await render(<FocusStatusPanel marks={[]} rating={NO_RATING} />)
    await fireEvent.press(screen.getByTestId(ITEM_TEST_IDS.rating))
    expect(figure()).toBe(50)
    expect(screen.queryByRole('button', { name: 'Remove rating' })).toBeNull()
  })

  it('draws nothing on a page with no mark', async () => {
    await render(<FocusStatusPanel marks={[]} rating={null} />)
    expect(screen.queryByLabelText('Yours')).toBeNull()
  })
})
