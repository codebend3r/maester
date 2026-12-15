import { afterEach, describe, expect, it, mock, spyOn } from 'bun:test'
import type { ArtistDetails } from '@raven/core'
import { QueryClient } from '@tanstack/react-query'
import { act, waitFor } from '@testing-library/react'
import { useChooseArtistBackground } from '@/query/useChooseArtistBackground'
import { ravenQueriesFor } from '@/query/ravenQueries'
import { recordingApi } from '@/test/recordingApi'
import { renderQueryHook } from '@/test/renderQueryHook'

const ARTIST_PAGE: ArtistDetails = {
  artist: {
    id: 1,
    name: 'Radiohead',
    sortName: 'Radiohead',
    mbid: null,
    photoVersion: 'v2',
    albumCount: 0,
    trackCount: 0,
  },
  albums: [],
  appearsOn: [],
  isFavourite: false,
}

const { api } = recordingApi({ body: null })
const queries = ravenQueriesFor(api)

const freshClient = () => new QueryClient({ defaultOptions: { queries: { retry: false } } })

describe('useChooseArtistBackground', () => {
  const spy = spyOn(api, 'setArtistBackground')

  afterEach(() => spy.mockReset())

  it("sets the choice, puts the answer on the artist's page, reads the options again and closes", async () => {
    spy.mockImplementation(async () => ARTIST_PAGE)
    const client = freshClient()
    client.setQueryData(queries.artistBackgroundsQuery(ARTIST_PAGE.artist.id).queryKey, {
      chosen: null,
      options: [],
    })
    const onChosen = mock()
    const { result } = renderQueryHook({
      client,
      hook: () =>
        useChooseArtistBackground({
          api,
          artistId: ARTIST_PAGE.artist.id,
          onChosen,
          onFailure: mock(),
        }),
    })

    act(() => result.current.mutate('cover-7'))

    await waitFor(() => expect(onChosen).toHaveBeenCalledTimes(1))
    expect(spy).toHaveBeenCalledWith({ artistId: ARTIST_PAGE.artist.id, key: 'cover-7' })
    expect(client.getQueryData(queries.artistQuery(ARTIST_PAGE.artist.id).queryKey)).toEqual(
      ARTIST_PAGE,
    )
    expect(
      client.getQueryState(queries.artistBackgroundsQuery(ARTIST_PAGE.artist.id).queryKey)!
        .isInvalidated,
    ).toBe(true)
  })

  it('hands a refusal to onFailure and stays open', async () => {
    const refusal = new Error('refused')
    spy.mockImplementation(() => Promise.reject(refusal))
    const onChosen = mock()
    const onFailure = mock()
    const { result } = renderQueryHook({
      client: freshClient(),
      hook: () =>
        useChooseArtistBackground({ api, artistId: ARTIST_PAGE.artist.id, onChosen, onFailure }),
    })

    act(() => result.current.mutate(null))

    await waitFor(() => expect(onFailure).toHaveBeenCalled())
    expect(onFailure.mock.calls[0]![0]).toBe(refusal)
    expect(onChosen).not.toHaveBeenCalled()
  })
})
