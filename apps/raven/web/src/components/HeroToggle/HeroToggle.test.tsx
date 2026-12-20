import { afterEach, describe, expect, it, spyOn } from 'bun:test'
import { act, cleanup, screen, waitFor } from '@testing-library/react'
import { QueryClient } from '@tanstack/react-query'
import userEvent from '@testing-library/user-event'
import { HERO_PICK_KINDS, type HeroCuration } from '@raven/core'
import { HeroToggle } from '@/components/HeroToggle/HeroToggle'
import { api } from '@/lib/api'
import { heroMovie } from '@/test/fixtures'
import { held } from '@/test/held'
import { renderWithProviders } from '@/test/render'

type CurationOfProps = { itemIds: readonly number[]; isCurated?: boolean; limit?: number }

const curationOf = ({
  itemIds,
  isCurated = itemIds.length > 0,
  limit = 10,
}: CurationOfProps): HeroCuration => ({
  isCurated,
  entries: itemIds.map((itemId) => heroMovie({ itemId })),
  limit,
})

// The switch's own title, picked by no file, so the hero shows its best.
const TOGGLED = 7

// The picks the switch sends: the lineup's titles with the files they show, and its own by title alone.
const picksOf = (itemIds: readonly number[]) =>
  itemIds.map((id) =>
    id === TOGGLED
      ? { kind: HERO_PICK_KINDS.item, id, libraryId: null }
      : { kind: HERO_PICK_KINDS.item, id, mediaId: id + 1000 },
  )

describe('HeroToggle', () => {
  const spies = { read: spyOn(api, 'getHeroCuration'), set: spyOn(api, 'setHeroCuration') }

  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })

  const open = (curation: HeroCuration) => {
    spies.read.mockImplementation(async () => curation)
    renderWithProviders({ ui: <HeroToggle itemId={TOGGLED} libraryId={null} />, client })
  }

  /**
   * The settle step refetches after the server answers; a test that ends first
   * lets that refetch redraw the switch outside act().
   */
  const untilRefetched = () => waitFor(() => expect(client.isFetching()).toBe(0))

  afterEach(() => {
    cleanup()
    client.clear()
    spies.read.mockReset()
    spies.set.mockReset()
  })

  it('shows nothing until the curation is read', () => {
    spies.read.mockImplementation(() => held<HeroCuration>().promise)
    renderWithProviders({ ui: <HeroToggle itemId={TOGGLED} libraryId={null} /> })
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('adds a title to the end of the lineup, and says so once it is in', async () => {
    spies.set.mockImplementation(async () => curationOf({ itemIds: [3, 7] }))
    open(curationOf({ itemIds: [3] }))
    const button = await screen.findByRole('button', { name: 'Add to hero' })
    expect(button).toHaveAttribute('aria-pressed', 'false')
    spies.read.mockImplementation(async () => curationOf({ itemIds: [3, 7] }))
    await userEvent.click(button)
    expect(spies.set).toHaveBeenCalledWith({ picks: picksOf([3, 7]) })
    expect(await screen.findByRole('button', { name: 'In hero' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await untilRefetched()
  })

  it('starts a lineup of its own when the newest releases stand in for one', async () => {
    spies.set.mockImplementation(async () => curationOf({ itemIds: [7] }))
    open(curationOf({ itemIds: [1, 2], isCurated: false }))
    await userEvent.click(await screen.findByRole('button', { name: 'Add to hero' }))
    expect(spies.set).toHaveBeenCalledWith({ picks: picksOf([7]) })
    await untilRefetched()
  })

  it('takes a title out of the lineup', async () => {
    spies.set.mockImplementation(async () => curationOf({ itemIds: [3] }))
    open(curationOf({ itemIds: [3, 7] }))
    await userEvent.click(await screen.findByRole('button', { name: 'In hero' }))
    await waitFor(() => expect(spies.set).toHaveBeenCalledWith({ picks: picksOf([3]) }))
    await untilRefetched()
  })

  it('shows the title in the hero before the server answers', async () => {
    const answer = held<HeroCuration>()
    spies.set.mockImplementation(() => answer.promise)
    open(curationOf({ itemIds: [] }))
    await userEvent.click(await screen.findByRole('button', { name: 'Add to hero' }))
    expect(await screen.findByRole('button', { name: 'In hero' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    spies.read.mockImplementation(async () => curationOf({ itemIds: [7] }))
    await act(async () => answer.answer(curationOf({ itemIds: [7] })))
    await untilRefetched()
  })

  it('puts the switch back when the server refuses', async () => {
    const answer = held<HeroCuration>()
    spies.set.mockImplementation(() => answer.promise)
    open(curationOf({ itemIds: [] }))
    await userEvent.click(await screen.findByRole('button', { name: 'Add to hero' }))
    await screen.findByRole('button', { name: 'In hero' })
    await act(async () => answer.refuse(new Error('Hero is full')))
    expect(await screen.findByRole('button', { name: 'Add to hero' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
    await untilRefetched()
  })

  it('holds a title back while the lineup is full, but still lets one in it come out', async () => {
    open(curationOf({ itemIds: [1, 2], limit: 2 }))
    expect(await screen.findByRole('button', { name: 'Add to hero' })).toBeDisabled()
    cleanup()
    open(curationOf({ itemIds: [7, 2], limit: 2 }))
    expect(await screen.findByRole('button', { name: 'In hero' })).toBeEnabled()
  })
})
