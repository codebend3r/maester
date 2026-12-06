import { describe, expect, it } from 'bun:test'
import { useLibraryViews } from '@/stores/libraryViews'
import { STORE_KEYS } from '@/stores/storage'

describe('useLibraryViews', () => {
  it('keeps each library’s choices apart, a later one beside the earlier', () => {
    useLibraryViews.getState().remember({ libraryId: 2, choice: { sort: 'random' } })
    useLibraryViews.getState().remember({ libraryId: 2, choice: { view: 'covers' } })
    useLibraryViews.getState().remember({ libraryId: 5, choice: { sort: 'title' } })
    expect(useLibraryViews.getState().choices).toEqual({
      2: { sort: 'random', view: 'covers' },
      5: { sort: 'title' },
    })
    expect(window.localStorage.getItem(STORE_KEYS.libraryViews)).toContain('covers')
  })

  it('reads back only the choices it can use', async () => {
    window.localStorage.setItem(
      STORE_KEYS.libraryViews,
      JSON.stringify({
        state: {
          choices: {
            2: { sort: 'largest', view: 'list' },
            3: { albums: { sort: 'year', order: 'ascending', seed: 0 } },
            4: { sort: 'sideways' },
            5: { view: 'list', colour: 'red' },
          },
        },
        version: 0,
      }),
    )
    await useLibraryViews.persist.rehydrate()
    expect(useLibraryViews.getState().choices).toEqual({
      2: { sort: 'largest', view: 'list' },
      3: { albums: { sort: 'year', order: 'ascending', seed: 0 } },
    })
  })
})
