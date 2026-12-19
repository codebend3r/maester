import { afterEach, describe, expect, it, mock, spyOn } from 'bun:test'
import { IMAGE_SOURCES, ITEM_IMAGE_KINDS, type ImageOption } from '@raven/core'
import { QueryClient } from '@tanstack/react-query'
import { act, waitFor } from '@testing-library/react'
import { KEY_PREFIXES } from '@/query/keys'
import { ravenQueriesFor } from '@/query/ravenQueries'
import { imageChoiceOf, useChooseItemImage } from '@/query/useChooseItemImage'
import { itemDetails } from '@/test/fixtures'
import { recordingApi } from '@/test/recordingApi'
import { renderQueryHook } from '@/test/renderQueryHook'

const DETAILS = itemDetails()

const TMDB_POSTER: ImageOption = {
  source: IMAGE_SOURCES.tmdb,
  ref: '/kestrel.jpg',
  width: 2000,
  height: 3000,
  language: 'en',
  current: false,
}

const LOCAL_POSTER: ImageOption = {
  source: IMAGE_SOURCES.local,
  ref: '/media/Busboys/poster.jpg',
  width: 1000,
  height: 1500,
  language: null,
  current: true,
}

const { api } = recordingApi({ body: DETAILS })
const queries = ravenQueriesFor(api)

const freshClient = () => new QueryClient({ defaultOptions: { queries: { retry: false } } })

describe('imageChoiceOf', () => {
  it('names a TMDB picture by its path and a file beside the media by its source alone', () => {
    expect(imageChoiceOf(TMDB_POSTER)).toEqual({ source: IMAGE_SOURCES.tmdb, ref: '/kestrel.jpg' })
    expect(imageChoiceOf(LOCAL_POSTER)).toEqual({ source: IMAGE_SOURCES.local })
  })
})

describe('useChooseItemImage', () => {
  const spy = spyOn(api, 'chooseItemImage')

  afterEach(() => spy.mockReset())

  it("asks for the library's choice, puts the answer on the item's page and reads the options and listings again", async () => {
    spy.mockImplementation(async () => DETAILS)
    const client = freshClient()
    const options = queries.itemImagesQuery({ id: DETAILS.id, libraryId: 2 }).queryKey
    const read = [options, KEY_PREFIXES.libraries, KEY_PREFIXES.home]
    read.forEach((key) => client.setQueryData(key, []))
    const { result } = renderQueryHook({
      client,
      hook: () =>
        useChooseItemImage({
          api,
          itemId: DETAILS.id,
          libraryId: 2,
          file: undefined,
          onFailure: mock(),
        }),
    })

    act(() => result.current.mutate({ kind: ITEM_IMAGE_KINDS.poster, option: TMDB_POSTER }))

    await waitFor(() =>
      expect(client.getQueryData(queries.itemQuery(DETAILS.id).queryKey)).toEqual(DETAILS),
    )
    expect(spy).toHaveBeenCalledWith({
      id: DETAILS.id,
      kind: ITEM_IMAGE_KINDS.poster,
      libraryId: 2,
      file: undefined,
      choice: { source: IMAGE_SOURCES.tmdb, ref: '/kestrel.jpg' },
    })
    await waitFor(() =>
      expect(read.map((key) => client.getQueryState(key)!.isInvalidated)).toEqual([
        true,
        true,
        true,
      ]),
    )
  })

  it("names a split card's file, so the card's own poster is the one chosen", async () => {
    spy.mockImplementation(async () => DETAILS)
    const { result } = renderQueryHook({
      client: freshClient(),
      hook: () =>
        useChooseItemImage({ api, itemId: DETAILS.id, libraryId: 2, file: 31, onFailure: mock() }),
    })

    act(() => result.current.mutate({ kind: ITEM_IMAGE_KINDS.poster, option: LOCAL_POSTER }))

    await waitFor(() => expect(spy).toHaveBeenCalledTimes(1))
    expect(spy.mock.calls[0]![0]).toEqual({
      id: DETAILS.id,
      kind: ITEM_IMAGE_KINDS.poster,
      libraryId: 2,
      file: 31,
      choice: { source: IMAGE_SOURCES.local },
    })
  })

  it('hands a refusal to onFailure', async () => {
    const refusal = new Error('refused')
    spy.mockImplementation(() => Promise.reject(refusal))
    const onFailure = mock()
    const { result } = renderQueryHook({
      client: freshClient(),
      hook: () =>
        useChooseItemImage({ api, itemId: DETAILS.id, libraryId: 2, file: undefined, onFailure }),
    })

    act(() => result.current.mutate({ kind: ITEM_IMAGE_KINDS.logo, option: TMDB_POSTER }))

    await waitFor(() => expect(onFailure).toHaveBeenCalled())
    expect(onFailure.mock.calls[0]![0]).toBe(refusal)
  })
})
