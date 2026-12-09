import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { artistNames } from '@raven/core'
import { AUDIO_STATES, useAudioQueue } from '@raven/ui/headless'
import { DEFAULT_SHARED_PREFS, LIBRARY_PAGE_COPY, PLAYER_COPY } from '@raven/wren'
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library'

import { queryClient } from '@/queryClient'
import { useWrenAccount } from '@raven/wren-native'
import { WREN_ROUTES } from '@raven/wren-native/headless'
import { useWrenPrefs } from '@/stores/wrenPrefs'
import { AIRBAG, LISTENER, PARANOID, musicApi } from '@raven/wren-native/testing'
import type * as NativeMock from '@/test/nativeMock'
import { WREN_TREE } from '@/test/wrenTree'

const mockApi = musicApi()

jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: async () => true,
  hideAsync: async () => {},
}))
jest.mock('@raven/native', () =>
  jest
    .requireActual<typeof NativeMock>('@/test/nativeMock')
    .nativeModuleMock({ apiOf: () => mockApi }),
)

const PLAYING = PLAYER_COPY.open({ title: AIRBAG.title, artists: artistNames(AIRBAG) })

describe('the sidebar', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    queryClient.clear()
    useAudioQueue.getState().clear()
    useWrenAccount.setState({ session: LISTENER })
    useWrenPrefs.setState(DEFAULT_SHARED_PREFS)
  })

  it('offers no Stop while nothing is queued', async () => {
    await renderRouter(WREN_TREE, { initialUrl: WREN_ROUTES.home })
    expect(await screen.findByRole('header', { name: LIBRARY_PAGE_COPY.recent })).toBeTruthy()
    expect(screen.queryByRole('button', { name: PLAYER_COPY.close })).toBeNull()
  })

  it('names the song playing over Stop, which stops the music, empties the queue and takes both away', async () => {
    await renderRouter(WREN_TREE, { initialUrl: WREN_ROUTES.home })
    await act(async () => useAudioQueue.getState().playTracks({ tracks: [AIRBAG, PARANOID] }))
    expect(await screen.findByRole('button', { name: PLAYING })).toBeTruthy()

    await fireEvent.press(screen.getByRole('button', { name: PLAYER_COPY.close }))

    expect(useAudioQueue.getState().state).toBe(AUDIO_STATES.empty)
    expect(useAudioQueue.getState().queue.order).toEqual([])
    expect(screen.queryByRole('button', { name: PLAYING })).toBeNull()
    expect(screen.queryByRole('button', { name: PLAYER_COPY.close })).toBeNull()
  })
})
