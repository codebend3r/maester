import { afterEach, describe, expect, it, mock, spyOn } from 'bun:test'
import { ALBUM_TYPES, type AlbumDetails, MATCH_STATES, ROUTES, pathFor } from '@raven/core'
import { QueryClient } from '@tanstack/react-query'
import { act, waitFor } from '@testing-library/react'
import { KEY_PREFIXES, KEY_ROOTS } from '@/query/keys'
import { ravenQueriesFor } from '@/query/ravenQueries'
import { useChooseAlbumCover } from '@/query/useChooseAlbumCover'
import { recordingApi } from '@/test/recordingApi'
import { renderQueryHook } from '@/test/renderQueryHook'

const ALBUM_PAGE: AlbumDetails = {
  album: {
    id: 4,
    libraryId: 2,
    title: 'OK Computer',
    sortTitle: 'OK Computer',
    year: 1997,
    releaseDate: '1997-05-21',
    type: ALBUM_TYPES.album,
    artists: [{ id: 1, name: 'Radiohead' }],
    isCompilation: false,
    trackCount: 0,
    duration: 0,
    coverVersion: 'v2',
    match: MATCH_STATES.matched,
    addedAt: '2026-01-01T00:00:00.000Z',
  },
  label: null,
  genres: [],
  mbid: null,
  discCount: 1,
  tracks: [],
  isFavourite: false,
}

const COVERS = { options: [], current: null, best: null, isChosen: false }

const { api, calls } = recordingApi({ body: COVERS })
const queries = ravenQueriesFor(api)

const freshClient = () => new QueryClient({ defaultOptions: { queries: { retry: false } } })

describe('albumCoversQuery', () => {
  it("is filed under the album's key and asks for its cover options", async () => {
    const query = queries.albumCoversQuery(ALBUM_PAGE.album.id)
    expect(query.queryKey.slice(0, KEY_PREFIXES.music.length)).toEqual([...KEY_PREFIXES.music])
    expect(await freshClient().fetchQuery(query)).toEqual(COVERS)
    expect(calls.at(-1)?.url).toBe(
      pathFor({ path: ROUTES.listAlbumCovers.path, params: { id: ALBUM_PAGE.album.id } }),
    )
  })
})

describe('useChooseAlbumCover', () => {
  const spy = spyOn(api, 'setAlbumCover')

  afterEach(() => spy.mockReset())

  it("sets the choice, puts the answer on the album's page, reads what carries its cover again and closes", async () => {
    spy.mockImplementation(async () => ALBUM_PAGE)
    const client = freshClient()
    const covers = queries.albumCoversQuery(ALBUM_PAGE.album.id).queryKey
    const listing = [...KEY_PREFIXES.library(ALBUM_PAGE.album.libraryId), KEY_ROOTS.albums]
    const elsewhere = [...KEY_PREFIXES.library(9), KEY_ROOTS.albums]
    const read = [covers, listing, elsewhere, KEY_PREFIXES.favourites, KEY_PREFIXES.playlists]
    read.forEach((key) => client.setQueryData(key, []))
    const onChosen = mock()
    const { result } = renderQueryHook({
      client,
      hook: () =>
        useChooseAlbumCover({
          api,
          albumId: ALBUM_PAGE.album.id,
          onChosen,
          onFailure: mock(),
        }),
    })

    act(() => result.current.mutate('cover-7'))

    await waitFor(() => expect(onChosen).toHaveBeenCalledTimes(1))
    expect(spy).toHaveBeenCalledWith({ albumId: ALBUM_PAGE.album.id, key: 'cover-7' })
    expect(client.getQueryData(queries.albumQuery(ALBUM_PAGE.album.id).queryKey)).toEqual(
      ALBUM_PAGE,
    )
    expect(read.map((key) => client.getQueryState(key)!.isInvalidated)).toEqual([
      true,
      true,
      false,
      true,
      true,
    ])
  })

  it('hands a refusal to onFailure and stays open', async () => {
    const refusal = new Error('refused')
    spy.mockImplementation(() => Promise.reject(refusal))
    const onChosen = mock()
    const onFailure = mock()
    const { result } = renderQueryHook({
      client: freshClient(),
      hook: () => useChooseAlbumCover({ api, albumId: ALBUM_PAGE.album.id, onChosen, onFailure }),
    })

    act(() => result.current.mutate(null))

    await waitFor(() => expect(onFailure).toHaveBeenCalled())
    expect(onFailure.mock.calls[0]![0]).toBe(refusal)
    expect(onChosen).not.toHaveBeenCalled()
  })
})
