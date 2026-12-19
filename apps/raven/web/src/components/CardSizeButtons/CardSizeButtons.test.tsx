import { afterEach, beforeEach, describe, expect, it } from 'bun:test'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CardSizeButtons } from '@/components/CardSizeButtons/CardSizeButtons'
import { CARD_SIZES, shownCardSizeOf, useCardSize } from '@/stores/cardSize'

const scale = () => document.documentElement.style.getPropertyValue('--card-scale')
const shownSize = () => shownCardSizeOf(useCardSize.getState())
const show = (libraryId: number | null) => act(() => useCardSize.getState().show(libraryId))
const setSize = (size: Parameters<ReturnType<typeof useCardSize.getState>['setSize']>[0]) =>
  act(() => useCardSize.getState().setSize(size))

describe('CardSizeButtons', () => {
  beforeEach(() => show(1))
  afterEach(() =>
    act(() =>
      useCardSize.setState({
        sizes: {},
        isShared: false,
        shared: CARD_SIZES.medium,
        shown: null,
      }),
    ),
  )

  it('makes the cards of the library on screen one size larger or smaller a press', async () => {
    render(<CardSizeButtons />)
    await userEvent.click(screen.getByRole('button', { name: 'Larger cards' }))
    expect(shownSize()).toBe(CARD_SIZES.large)
    expect(scale()).toBe('1.2')
    await userEvent.click(screen.getByRole('button', { name: 'Smaller cards' }))
    await userEvent.click(screen.getByRole('button', { name: 'Smaller cards' }))
    expect(shownSize()).toBe(CARD_SIZES.small)
    expect(scale()).toBe('0.85')
    expect(screen.getByText('Small')).toBeTruthy()
  })

  it('keeps a size for each library, so one library never changes another', async () => {
    render(<CardSizeButtons />)
    await userEvent.click(screen.getByRole('button', { name: 'Larger cards' }))
    show(2)
    expect(shownSize()).toBe(CARD_SIZES.medium)
    expect(scale()).toBe('1')
    await userEvent.click(screen.getByRole('button', { name: 'Smaller cards' }))
    expect(useCardSize.getState().sizes).toEqual({ 1: CARD_SIZES.large, 2: CARD_SIZES.small })
    show(1)
    expect(scale()).toBe('1.2')
  })

  it('greys out the end that has no further to go', () => {
    setSize(CARD_SIZES.extraSmall)
    render(<CardSizeButtons />)
    expect(screen.getByRole('button', { name: 'Smaller cards' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Larger cards' })).toBeEnabled()
    setSize(CARD_SIZES.extraLarge)
    expect(screen.getByRole('button', { name: 'Larger cards' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Smaller cards' })).toBeEnabled()
  })

  it('holds at the ends', () => {
    setSize(CARD_SIZES.extraLarge)
    act(() => useCardSize.getState().step(1))
    expect(shownSize()).toBe(CARD_SIZES.extraLarge)
  })

  it('gives every library one size once Settings shares it, and each its own again once it does not', async () => {
    render(<CardSizeButtons />)
    await userEvent.click(screen.getByRole('button', { name: 'Larger cards' }))
    act(() => useCardSize.getState().setShared(true))
    expect(scale()).toBe('1')
    await userEvent.click(screen.getByRole('button', { name: 'Smaller cards' }))
    show(2)
    expect(scale()).toBe('0.85')
    show(null)
    expect(scale()).toBe('0.85')
    act(() => useCardSize.getState().setShared(false))
    show(1)
    expect(scale()).toBe('1.2')
  })

  it('changes nothing with no library on screen', () => {
    show(null)
    act(() => useCardSize.getState().step(1))
    expect(useCardSize.getState().sizes).toEqual({})
    expect(scale()).toBe('1')
  })
})
