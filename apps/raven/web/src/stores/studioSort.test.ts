import { SORT_DIRECTIONS, STUDIO_SORT_FIELDS, type StudioSort } from '@raven/core'
import { afterEach, describe, expect, it } from 'bun:test'
import { STORE_KEYS } from '@/stores/storage'
import { useStudioSort } from '@/stores/studioSort'

const initial = useStudioSort.getInitialState()

const BY_NAME: StudioSort = {
  field: STUDIO_SORT_FIELDS.name,
  direction: SORT_DIRECTIONS.descending,
}

const reopenWith = async (saved: unknown) => {
  useStudioSort.setState(initial, true)
  window.localStorage.setItem(
    STORE_KEYS.studioSort,
    typeof saved === 'string' ? saved : JSON.stringify({ state: saved, version: 0 }),
  )
  await useStudioSort.persist.rehydrate()
  return useStudioSort.getState().sort
}

afterEach(() => {
  window.localStorage.clear()
  useStudioSort.setState(initial, true)
})

describe('useStudioSort', () => {
  it('starts with the most titles first', () => {
    expect(useStudioSort.getState().sort).toEqual({
      field: STUDIO_SORT_FIELDS.titles,
      direction: SORT_DIRECTIONS.descending,
    })
  })

  it('remembers the order picked', async () => {
    useStudioSort.getState().setSort(BY_NAME)
    const saved = window.localStorage.getItem(STORE_KEYS.studioSort) ?? ''
    expect(await reopenWith(saved)).toEqual(BY_NAME)
  })

  it('starts afresh from a saved order it does not know', async () => {
    expect(await reopenWith({ sort: { field: 'size', direction: 'ascending' } })).toEqual(
      initial.sort,
    )
    expect(await reopenWith({ sort: 'name' })).toEqual(initial.sort)
  })
})
