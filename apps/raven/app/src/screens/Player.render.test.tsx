import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'
import {
  HTTP_METHODS,
  APP_CLIENT_CALLS,
  DEFAULT_THEME,
  DOUBLE_TAP_MS,
  HLS_PARAMS,
  HLS_PATHS,
  MEDIA_TICKET_PARAM,
  PLAYBACK_MODES,
  THEMES,
  THEME_TONES,
  mediaLabel,
  toQueryString,
} from '@raven/core'
import type { ApiForProps } from '@raven/native'
import type * as Native from '@raven/native'
import { ACCOUNT_ACCESS_MESSAGES, type AppServer } from '@raven/native/headless'
import {
  CONTROLS_LINGER_SECONDS,
  PLAYBACK_MODE_NAMES,
  SAVE_EVERY_S,
  usePlayerPrefs,
} from '@raven/ui/headless'
import { sleep } from '@shared/http'
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react-native'
import { ActionSheetIOS, StyleSheet } from 'react-native'
import type { ReactVideoProps } from 'react-native-video'
import { SelectedTrackType } from 'react-native-video'
import { type HeardRequest, STATUSES, pathWithId } from '@raven/native/testing'

import { useAccountSession } from '@/account/session'
import { TITLE_LINES } from '@/layouts/PlayerChromeStyles.touch'
import { PLAY_STATE_TEST_IDS, TAP_AREA_TEST_ID } from '@/layouts/PlayerMark.touch'
import { PLAYER_COPY, SKIP_SECONDS } from '@/layouts/playerKit'
import { SEEK_GRACE_MS } from '@/player/startUp'
import { APPLE_ERROR_DOMAINS, URL_ERROR_HTTP_CODES } from '@/player/playerErrors'
import { APP_ROUTES, APP_ROUTE_PARAMS, PLAY_FROM } from '@/routes'
import { Player } from '@/screens/Player'
import { useActiveServer } from '@/stores/activeServer'
import { DEFAULT_APP_PREFS, useAppPrefs } from '@/stores/appPrefs'
import { NAS } from '@/test/homeServer'
import {
  BUSBOYS_MP4,
  BUSBOYS_PICTURES,
  BUSBOYS_UNSUBTITLED,
  CUE_TEXT,
  GOOD_NEWS_INTRO,
  GOOD_NEWS_MP4,
  PICTURE_LANGUAGE,
  playerApi,
} from '@/test/playerServer'
import { createScreenClient, renderScreen, untilIdle } from '@/test/renderScreen'
import { SIZES, appThemeOf } from '@/theme/appTheme'
import type * as VideoMock from '@raven/native/testing/video'
import { drawnVideo, moveVideoTo, resetDrawnVideo, startVideo } from '@raven/native/testing/video'

const mockPush = jest.fn()
const mockPathname = jest.fn((): string => APP_ROUTES.play)
const mockBack = jest.fn()
const mockParams = jest.fn((): Record<string, string> => ({
  [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_MP4.id),
}))
// What the server heard, and how it answers the ticket, per test.
const mockServer: { heard: HeardRequest[]; ticketStatus: number } = {
  heard: [],
  ticketStatus: STATUSES.ok,
}

// The corner's time of day, whatever the hour.
const CLOCK = /^\d{1,2}:\d{2}/

// An iPhone's window, upright or sideways, as each test holds it.
const PORTRAIT_WINDOW = { width: 390, height: 844, scale: 3, fontScale: 1 } as const
const LANDSCAPE_WINDOW = { width: 844, height: 390, scale: 3, fontScale: 1 } as const
const mockWindow = jest.fn<() => typeof PORTRAIT_WINDOW | typeof LANDSCAPE_WINDOW>(
  () => PORTRAIT_WINDOW,
)

// The size of the time of day in the corner, found by the play mode its label ends on.
const cornerClockSize = () => {
  const corner = screen.getByLabelText(new RegExp(`${PLAYBACK_MODE_NAMES[PLAYBACK_MODES.direct]}$`))
  return styleOf(within(corner).getByText(CLOCK))?.fontSize ?? null
}

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWindow(),
}))
jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  useRouter: () => ({ push: mockPush, back: mockBack, canGoBack: () => true }),
  useLocalSearchParams: () => mockParams(),
  usePathname: () => mockPathname(),
}))
const mockApi = jest.fn((_server: AppServer) =>
  playerApi({
    hear: (request) => {
      mockServer.heard = [...mockServer.heard, request]
    },
    ticketStatus: mockServer.ticketStatus,
  }),
)

jest.mock('@raven/native', () => ({
  ...jest.requireActual<typeof Native>('@raven/native'),
  apiFor: ({ server }: ApiForProps) => mockApi(server),
  openEventsFor: () => () => ({ addEventListener: () => {}, close: () => {} }),
  watchNetwork: () => () => {},
  cookieJar: { read: async () => ({}), forget: async () => {} },
  secretStore: {
    getItemAsync: async () => null,
    setItemAsync: async () => {},
    deleteItemAsync: async () => {},
  },
}))
jest.mock('react-native-video', () =>
  jest.requireActual<typeof VideoMock>('@raven/native/testing/video').videoModuleMock(),
)

// The wash and the play state's mark are hidden from assistive technology, which the queries leave out unless asked.
const HIDDEN = { includeHiddenElements: true } as const

const shown = { client: createScreenClient() }

let servers = 0

const renderPlayer = async (params: Record<string, string>) => {
  mockParams.mockReturnValue(params)
  shown.client = createScreenClient()
  return renderScreen({ ui: <Player />, client: shown.client })
}

// The picture under the controls, which takes the taps and the holds.
const surface = () =>
  screen.getByRole('button', {
    name: new RegExp(
      `^(${PLAYER_COPY.showControls}|${PLAYER_COPY.pausePicture}|${PLAYER_COPY.playPicture})$`,
    ),
  })

// A touch on each half of the jest window, which is 750 points wide.
const RIGHT = { nativeEvent: { pageX: 700 } }
const LEFT = { nativeEvent: { pageX: 20 } }

// The props the player was last drawn with.
const videoProps = (): ReactVideoProps => {
  const { props } = drawnVideo
  if (props === null) throw new Error('The player was never drawn')
  return props
}

// The player's props once it has a source to play.
const loadedVideo = async (): Promise<ReactVideoProps> => {
  await screen.findByRole('button', { name: 'Pause' })
  return videoProps()
}

// The ticket the test server hands out, and the account signed in beside it.
const PLAYER_TICKET = 'tkt.player'

const SIGNED_IN = {
  accessToken: 'token.signed-in',
  refreshToken: 'token.refresh',
  expiresAt: 4_000_000_000_000,
  userId: 'user',
  email: 'viewer@example.com',
} as const

const progressPath = pathWithId({ path: APP_CLIENT_CALLS.saveProgress.path, id: BUSBOYS_MP4.id })
const playsPath = pathWithId({ path: APP_CLIENT_CALLS.recordPlay.path, id: BUSBOYS_MP4.id })

// The audio track every save names: the file's only one.
const AUDIO_PLAYED = 0

const savedSpots = (): unknown[] =>
  mockServer.heard
    .filter(({ method, path }) => method === HTTP_METHODS.put && path === progressPath)
    .map(({ body }) => body)

const playsRecorded = (): number =>
  mockServer.heard.filter(({ method, path }) => method === HTTP_METHODS.post && path === playsPath)
    .length

// A light theme, whose page colours would vanish over a bright picture.
const PATINA = THEMES.find((theme) => theme.name === 'Patina')?.id ?? DEFAULT_THEME

// What a drawn element is painted with.
const styleOf = (node: ReturnType<typeof screen.getByRole>) => StyleSheet.flatten(node.props.style)

// Fires what the player says as it opens Busboys and starts.
const start = async (props: ReactVideoProps) =>
  startVideo({ props, duration: BUSBOYS_MP4.duration ?? 0 })

describe('Player on a phone or tablet', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockWindow.mockImplementation(() => PORTRAIT_WINDOW)
    mockServer.heard = []
    mockServer.ticketStatus = STATUSES.ok
    resetDrawnVideo()
    useAppPrefs.setState(DEFAULT_APP_PREFS)
    usePlayerPrefs.setState({
      subtitles: { on: false, language: null },
      controlsLingerSeconds: CONTROLS_LINGER_SECONDS.initial,
    })
    // A server of its own for each test, so no test plays on a ticket or a probe another held.
    const server = { ...NAS, id: `0f8fad5b-d9cb-469f-a165-${String(++servers).padStart(12, '0')}` }
    useActiveServer.setState({ servers: [server], activeId: server.id })
  })

  /**
   * The subtitle windows keep their own half hour in the cache, which would hold jest open: the
   * screen goes first, so no query is let go of after the cache is emptied.
   */
  afterEach(async () => {
    await untilIdle(shown.client)
    await cleanup()
    shown.client.clear()
    jest.restoreAllMocks()
  })

  it('starts Resume at the spot it names, playing the file as it is', async () => {
    await renderPlayer({
      [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_MP4.id),
      [APP_ROUTE_PARAMS.at]: String(BUSBOYS_MP4.position),
    })
    const props = await loadedVideo()
    expect(props.source!.uri).toBe(
      `${NAS.origin}${pathWithId({ path: APP_CLIENT_CALLS.file.path, id: BUSBOYS_MP4.id })}`,
    )
    expect(props.source!.startPosition ?? null).toBeNull()
    expect(screen.getByText(mediaLabel(BUSBOYS_MP4))).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Back' })).toBeTruthy()
  })

  it(`saves the spot every ${SAVE_EVERY_S} seconds of play and on a pause`, async () => {
    await renderPlayer({
      [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_MP4.id),
      [APP_ROUTE_PARAMS.at]: String(BUSBOYS_MP4.position),
    })
    const props = await loadedVideo()
    await start(props)
    const from = BUSBOYS_MP4.position
    await moveVideoTo({ props, seconds: from + SAVE_EVERY_S / 2 })
    await moveVideoTo({ props, seconds: from + SAVE_EVERY_S })
    await moveVideoTo({ props, seconds: from + SAVE_EVERY_S * 1.5 })
    await moveVideoTo({ props, seconds: from + SAVE_EVERY_S * 2 })
    await moveVideoTo({ props, seconds: from + SAVE_EVERY_S * 2.5 })
    await fireEvent.press(screen.getByRole('button', { name: 'Pause' }))
    expect(videoProps().paused).toBe(true)
    await act(async () => {
      videoProps().onPlaybackStateChanged!({ isPlaying: false, isSeeking: false })
    })
    expect(savedSpots()).toEqual([
      { position: from + SAVE_EVERY_S, audio: AUDIO_PLAYED },
      { position: from + SAVE_EVERY_S * 2, audio: AUDIO_PLAYED },
      { position: from + SAVE_EVERY_S * 2.5, audio: AUDIO_PLAYED },
    ])
  })

  it('records the play once, as it starts, and none more on the way past the watched percentage', async () => {
    await renderPlayer({ [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_MP4.id) })
    const props = await loadedVideo()
    await start(props)
    expect(playsRecorded()).toBe(1)
    const length = BUSBOYS_MP4.duration ?? 0
    const ninety = length * 0.9
    await [ninety - 600, ninety - 300, ninety, ninety + 300].reduce(
      (before, seconds) => before.then(() => moveVideoTo({ props, seconds })),
      Promise.resolve(),
    )
    expect(playsRecorded()).toBe(1)
    expect(savedSpots()).toContainEqual({ position: ninety, audio: AUDIO_PLAYED })
  })

  it('says so, with no PIN prompt, when the video sits in a locked library', async () => {
    mockServer.ticketStatus = STATUSES.locked
    await renderPlayer({ [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_MP4.id) })
    expect(await screen.findByText("This video's library on nas:8080 is locked.")).toBeTruthy()
    expect(mockPush).not.toHaveBeenCalled()
  })

  it('reloads the remux from the same spot when direct play fails', async () => {
    await renderPlayer({
      [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_MP4.id),
      [APP_ROUTE_PARAMS.at]: String(BUSBOYS_MP4.position),
    })
    const props = await loadedVideo()
    await start(props)
    await moveVideoTo({ props, seconds: 3125 })
    await act(async () => {
      props.onError!({ error: { code: -11828, localizedDescription: 'Cannot Open' } })
    })
    const master = pathWithId({ path: HLS_PATHS.master, id: BUSBOYS_MP4.id })
    await screen.findByRole('button', { name: 'Pause' })
    expect(videoProps().source!.uri).toBe(
      `${NAS.origin}${master}?${HLS_PARAMS.mode}=${PLAYBACK_MODES.remux}&${HLS_PARAMS.start}=3125`,
    )
    await startVideo({ props: videoProps(), duration: BUSBOYS_MP4.duration ?? 0 })
    expect(drawnVideo.seek).toHaveBeenLastCalledWith(3125)
  })

  describe('under an account', () => {
    const file = pathWithId({ path: APP_CLIENT_CALLS.file.path, id: BUSBOYS_MP4.id })
    const master = pathWithId({ path: HLS_PATHS.master, id: BUSBOYS_MP4.id })
    const ticketQuery = toQueryString({ [MEDIA_TICKET_PARAM]: PLAYER_TICKET })
    // The remux's master, opening its session at `start` seconds.
    const remuxQuery = (opensAt: number) =>
      toQueryString({
        [HLS_PARAMS.mode]: PLAYBACK_MODES.remux,
        [HLS_PARAMS.start]: String(opensAt),
        [MEDIA_TICKET_PARAM]: PLAYER_TICKET,
      })
    // What AVPlayer said on the iOS simulator once the server had forgotten the stream's session.
    const SESSION_GONE = {
      error: {
        code: URL_ERROR_HTTP_CODES.notFound,
        domain: APPLE_ERROR_DOMAINS.url,
        localizedDescription: 'The requested URL was not found on this server.',
      },
    }

    beforeEach(() => {
      useAccountSession.setState({ session: SIGNED_IN })
    })

    afterEach(() => {
      useAccountSession.setState({ session: null })
    })

    it("plays by ticket from the server's own address, with neither cookie nor Bearer", async () => {
      await renderPlayer({ [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_MP4.id) })
      const props = await loadedVideo()
      expect(props.source!.uri).toBe(`${NAS.origin}${file}?${ticketQuery}`)
      expect(props.source!.headers).toEqual({})
    })

    it('opens the master again from the spot when the server lets go of the stream mid-play', async () => {
      await renderPlayer({
        [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_MP4.id),
        [APP_ROUTE_PARAMS.at]: String(BUSBOYS_MP4.position),
      })
      const direct = await loadedVideo()
      await start(direct)
      await act(async () => {
        direct.onError!({ error: { code: -11828, localizedDescription: 'Cannot Open' } })
      })
      await screen.findByRole('button', { name: 'Pause' })
      const stream = videoProps()
      expect(stream.source!.uri).toBe(
        `${NAS.origin}${master}?${remuxQuery(BUSBOYS_MP4.position ?? 0)}`,
      )
      await start(stream)
      await moveVideoTo({ props: stream, seconds: 4210 })
      await act(async () => {
        stream.onError!(SESSION_GONE)
      })
      await screen.findByRole('button', { name: 'Pause' })
      expect(videoProps().source!.uri).toBe(`${NAS.origin}${master}?${remuxQuery(4210)}`)
      await start(videoProps())
      expect(drawnVideo.seek).toHaveBeenLastCalledWith(4210)
      expect(
        screen.queryByText("This video didn't start in any of the ways the server offers."),
      ).toBeNull()
    })

    it("shows the account's refusal in raven player's words when the server withholds the ticket", async () => {
      mockServer.ticketStatus = STATUSES.forbidden
      await renderPlayer({ [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_MP4.id) })
      expect(await screen.findByText(ACCOUNT_ACCESS_MESSAGES.removed(NAS.name))).toBeTruthy()
    })
  })

  it('skips ten seconds either way from where the video is', async () => {
    await renderPlayer({ [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_MP4.id) })
    const props = await loadedVideo()
    await start(props)
    await moveVideoTo({ props, seconds: 100 })
    await fireEvent.press(screen.getByRole('button', { name: 'Forward 10 seconds' }))
    expect(drawnVideo.seek).toHaveBeenLastCalledWith(110)
    await fireEvent.press(screen.getByRole('button', { name: 'Back 10 seconds' }))
    expect(drawnVideo.seek).toHaveBeenLastCalledWith(100)
  })

  it('skips 20 and then 30 seconds as the skips come quickly, the buttons and the double taps together', async () => {
    await renderPlayer({ [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_MP4.id) })
    const props = await loadedVideo()
    await start(props)
    await moveVideoTo({ props, seconds: 100 })
    await fireEvent.press(screen.getByRole('button', { name: 'Forward 10 seconds' }))
    expect(drawnVideo.seek).toHaveBeenLastCalledWith(110)
    // The first tap of a pair moves nothing and the second skips; neither pauses the video.
    const before = drawnVideo.seek.mock.calls.length
    await fireEvent.press(surface(), RIGHT)
    expect(drawnVideo.seek).toHaveBeenCalledTimes(before)
    await fireEvent.press(surface(), RIGHT)
    expect(drawnVideo.seek).toHaveBeenLastCalledWith(130)
    expect(videoProps().paused).toBe(false)
    await fireEvent.press(surface(), RIGHT)
    expect(drawnVideo.seek).toHaveBeenLastCalledWith(160)
    expect(screen.getByLabelText(PLAYER_COPY.forward(30))).toBeTruthy()
    await fireEvent.press(surface(), LEFT)
    await fireEvent.press(surface(), LEFT)
    expect(drawnVideo.seek).toHaveBeenLastCalledWith(150)
  })

  it("clears the wash over the tapped half after a first double tap, whose skip's mark is its sibling", async () => {
    await renderPlayer({ [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_MP4.id) })
    const props = await loadedVideo()
    await start(props)
    await moveVideoTo({ props, seconds: 100 })
    await fireEvent.press(surface(), RIGHT)
    await fireEvent.press(surface(), RIGHT)
    expect(screen.getAllByTestId(TAP_AREA_TEST_ID, HIDDEN)).toHaveLength(1)
    // The player goes on saying where it is, which draws the chrome again under the wash.
    await moveVideoTo({ props, seconds: 110 })
    await moveVideoTo({ props, seconds: 111 })
    await waitFor(() => expect(screen.queryAllByTestId(TAP_AREA_TEST_ID, HIDDEN)).toHaveLength(0))
    await moveVideoTo({ props, seconds: 112 })
    expect(screen.queryAllByTestId(TAP_AREA_TEST_ID, HIDDEN)).toHaveLength(0)
  })

  it('plays at twice the speed while a finger rests on the right, and holds the picture to run it back on the left', async () => {
    await renderPlayer({ [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_MP4.id) })
    const props = await loadedVideo()
    await start(props)
    await moveVideoTo({ props, seconds: 100 })
    await fireEvent(surface(), 'longPress', RIGHT)
    expect(videoProps()).toMatchObject({ rate: 2, paused: false })
    expect(screen.getByLabelText(PLAYER_COPY.holdForward(2))).toBeTruthy()
    await fireEvent(surface(), 'touchEnd')
    expect(videoProps()).toMatchObject({ rate: 1, paused: false })
    await fireEvent(surface(), 'longPress', LEFT)
    expect(videoProps()).toMatchObject({ rate: 1, paused: true })
    // The hold steps back on a timer, which a busy run can keep waiting.
    await waitFor(() => expect(drawnVideo.seek.mock.calls.at(-1)?.[0]).toBeLessThan(100), {
      timeout: 5000,
    })
    await fireEvent(surface(), 'touchEnd')
    expect(videoProps().paused).toBe(false)
  })

  it('mutes and unmutes from the speaker, and holding it stands the volume slider over it', async () => {
    usePlayerPrefs.setState({ volume: 0.6, muted: false })
    await renderPlayer({ [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_MP4.id) })
    const props = await loadedVideo()
    await start(props)
    expect(screen.queryByRole('adjustable', { name: PLAYER_COPY.volume })).toBeNull()
    await fireEvent(screen.getByRole('button', { name: PLAYER_COPY.mute }), 'longPress')
    const slider = screen.getByRole('adjustable', { name: PLAYER_COPY.volume })
    expect(slider.props.accessibilityValue).toEqual({ min: 0, max: 100, now: 60 })
    await fireEvent(slider, 'accessibilityAction', { nativeEvent: { actionName: 'increment' } })
    expect(usePlayerPrefs.getState().volume).toBe(0.7)
    await fireEvent.press(screen.getByRole('button', { name: PLAYER_COPY.mute }))
    expect(usePlayerPrefs.getState().muted).toBe(true)
    expect(await screen.findByRole('button', { name: PLAYER_COPY.unmute })).toBeTruthy()
    expect(drawnVideo.props?.muted).toBe(true)
    await fireEvent(screen.getByRole('button', { name: PLAYER_COPY.unmute }), 'longPress')
    expect(screen.queryByRole('adjustable', { name: PLAYER_COPY.volume })).toBeNull()
  })

  it('holds the video paused, seeks to the resume spot once loaded, and plays when the seek lands', async () => {
    await renderPlayer({
      [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_MP4.id),
      [APP_ROUTE_PARAMS.at]: '1282',
    })
    const props = await loadedVideo()
    // The library's own startPosition seeks and plays at once, which stalled a 4K file on an iPad.
    expect(props.source?.startPosition ?? null).toBeNull()
    expect(props.paused).toBe(true)
    await act(async () => {
      props.onLoad?.({
        currentTime: 0,
        duration: BUSBOYS_MP4.duration ?? 0,
        naturalSize: { width: 3840, height: 2160, orientation: 'landscape' },
        audioTracks: [],
        textTracks: [],
        videoTracks: [],
      })
    })
    expect(drawnVideo.seek).toHaveBeenLastCalledWith(1282)
    expect(videoProps().paused).toBe(true)
    await act(async () => {
      videoProps().onSeek?.({ currentTime: 1282, seekTime: 1282 })
    })
    expect(videoProps().paused).toBe(false)
  })

  it('plays anyway when the resume seek is never reported', async () => {
    await renderPlayer({
      [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_MP4.id),
      [APP_ROUTE_PARAMS.at]: '1282',
    })
    const props = await loadedVideo()
    await act(async () => {
      props.onLoad?.({
        currentTime: 0,
        duration: BUSBOYS_MP4.duration ?? 0,
        naturalSize: { width: 3840, height: 2160, orientation: 'landscape' },
        audioTracks: [],
        textTracks: [],
        videoTracks: [],
      })
    })
    expect(videoProps().paused).toBe(true)
    await waitFor(() => expect(videoProps().paused).toBe(false), { timeout: SEEK_GRACE_MS + 2000 })
  })

  it('plays a video from the very beginning as it loads, with no seek', async () => {
    await renderPlayer({
      [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_UNSUBTITLED.id),
      [APP_ROUTE_PARAMS.from]: PLAY_FROM.start,
    })
    const props = await loadedVideo()
    await act(async () => {
      props.onLoad?.({
        currentTime: 0,
        duration: 100,
        naturalSize: { width: 1920, height: 1080, orientation: 'landscape' },
        audioTracks: [],
        textTracks: [],
        videoTracks: [],
      })
    })
    expect(drawnVideo.seek).not.toHaveBeenCalled()
    expect(videoProps().paused).toBe(false)
  })

  it('draws every control as an icon said by its label, with no words but the times', async () => {
    await renderPlayer({ [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_MP4.id) })
    const props = await loadedVideo()
    await start(props)
    ;[
      PLAYER_COPY.leave,
      PLAYER_COPY.restart,
      PLAYER_COPY.back(SKIP_SECONDS),
      PLAYER_COPY.pause,
      PLAYER_COPY.forward(SKIP_SECONDS),
    ].forEach((name) => {
      expect(screen.getByRole('button', { name })).toBeTruthy()
      expect(screen.queryByText(name)).toBeNull()
    })
    expect(screen.queryByText(PLAYER_COPY.audio)).toBeNull()
    expect(screen.queryByText(PLAYER_COPY.subtitles)).toBeNull()
  })

  it('pauses and plays on a lone tap anywhere on the picture while the controls are up', async () => {
    await renderPlayer({ [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_MP4.id) })
    const props = await loadedVideo()
    await start(props)
    expect(videoProps().paused).toBe(false)
    await fireEvent.press(screen.getByRole('button', { name: PLAYER_COPY.pausePicture }))
    // The tap waits out the double tap's window before it answers.
    expect(videoProps().paused).toBe(false)
    await waitFor(() => expect(videoProps().paused).toBe(true))
    expect(screen.getByText(mediaLabel(BUSBOYS_MP4))).toBeTruthy()
    await fireEvent.press(screen.getByRole('button', { name: PLAYER_COPY.playPicture }))
    await waitFor(() => expect(videoProps().paused).toBe(false))
    expect(screen.getByText(mediaLabel(BUSBOYS_MP4))).toBeTruthy()
  })

  it("marks the middle of the picture with the bar button's icon, pause while it plays and play while paused, inside the controls that fade", async () => {
    await renderPlayer({ [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_MP4.id) })
    const props = await loadedVideo()
    await start(props)
    const playing = screen.getByTestId(PLAY_STATE_TEST_IDS.playing, HIDDEN)
    expect(screen.queryByTestId(PLAY_STATE_TEST_IDS.paused, HIDDEN)).toBeNull()
    // The mark is the controls' own, so their fade is its fade.
    const controls = screen.getByRole('button', { name: PLAYER_COPY.leave })
    // The nearest view above a node whose opacity fades it.
    const faderOf = (node: typeof playing | null): typeof playing | null => {
      if (node === null) return null
      if (StyleSheet.flatten(node.props.style)?.opacity !== undefined) return node
      return faderOf(node.parent)
    }
    expect(faderOf(playing)).not.toBeNull()
    expect(faderOf(playing)).toBe(faderOf(controls))
    // The drawing an icon's paths make, so two icons compare by what they show.
    const drawingOf = (node: typeof playing) =>
      node.queryAll((child) => typeof child.props.d === 'string').map((path) => path.props.d)
    const pauseButton = screen.getByRole('button', { name: PLAYER_COPY.pause })
    expect(drawingOf(playing)).toEqual(drawingOf(pauseButton))
    await fireEvent.press(pauseButton)
    const paused = screen.getByTestId(PLAY_STATE_TEST_IDS.paused, HIDDEN)
    expect(screen.queryByTestId(PLAY_STATE_TEST_IDS.playing, HIDDEN)).toBeNull()
    expect(drawingOf(paused)).toEqual(
      drawingOf(screen.getByRole('button', { name: PLAYER_COPY.play })),
    )
  })

  it('only brings the controls back on a tap once they have gone, and pauses on the next', async () => {
    await renderPlayer({ [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_MP4.id) })
    const props = await loadedVideo()
    await start(props)
    // No linger at all, so the controls go at once.
    await act(async () => usePlayerPrefs.setState({ controlsLingerSeconds: 0 }))
    const hidden = await screen.findByRole('button', { name: PLAYER_COPY.showControls })
    await act(async () =>
      usePlayerPrefs.setState({ controlsLingerSeconds: CONTROLS_LINGER_SECONDS.max }),
    )
    await fireEvent.press(hidden)
    const picture = await screen.findByRole('button', { name: PLAYER_COPY.pausePicture })
    // Longer than the double tap's window: the tap that showed the controls never pauses.
    await act(async () => sleep(DOUBLE_TAP_MS * 2))
    expect(videoProps().paused).toBe(false)
    await fireEvent.press(picture)
    await waitFor(() => expect(videoProps().paused).toBe(true))
  })

  it('keeps the title to two lines upright, with the corner at the top right and its time smaller', async () => {
    await renderPlayer({ [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_MP4.id) })
    await start(await loadedVideo())
    expect(screen.getByText(mediaLabel(BUSBOYS_MP4)).props.numberOfLines).toBe(TITLE_LINES)
    expect(cornerClockSize()).toBe(SIZES.textLg)
  })

  it('keeps the title to two lines sideways, with the corner at the top right in full size', async () => {
    mockWindow.mockImplementation(() => LANDSCAPE_WINDOW)
    await renderPlayer({ [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_MP4.id) })
    await start(await loadedVideo())
    expect(screen.getByText(mediaLabel(BUSBOYS_MP4)).props.numberOfLines).toBe(TITLE_LINES)
    expect(cornerClockSize()).toBe(SIZES.textXl)
  })

  it("draws the picked track's cues from the server's WebVTT while they last", async () => {
    usePlayerPrefs.setState({ subtitles: { on: true, language: null } })
    await renderPlayer({ [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_MP4.id) })
    const props = await loadedVideo()
    await start(props)
    expect(screen.getByRole('button', { name: 'Subtitles: English' })).toBeTruthy()
    await moveVideoTo({ props, seconds: 15 })
    expect(await screen.findByText(CUE_TEXT)).toBeTruthy()
    await moveVideoTo({ props, seconds: 25 })
    expect(screen.queryByText(CUE_TEXT)).toBeNull()
  })

  it("keeps its glass icons and the title the player's dark look under Patina, and the sheet dark", async () => {
    usePlayerPrefs.setState({ subtitles: { on: true, language: null } })
    useAppPrefs.setState({ theme: PATINA })
    const { palette, overPicture } = appThemeOf(PATINA)
    const sheets: (string | undefined)[] = []
    jest.spyOn(ActionSheetIOS, 'showActionSheetWithOptions').mockImplementation((options) => {
      sheets.push(options.userInterfaceStyle)
    })
    await renderPlayer({ [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_MP4.id) })
    await loadedVideo()

    const chip = screen.getByRole('button', { name: 'Subtitles: English' })
    expect(overPicture.quiet).not.toBe(palette.quiet)
    expect(overPicture.text).not.toBe(palette.text)
    ;['Subtitles: English', 'Back'].forEach((name) => {
      expect(styleOf(screen.getByRole('button', { name }))?.backgroundColor ?? null).toBe(
        overPicture.quiet,
      )
    })
    expect(styleOf(screen.getByText(mediaLabel(BUSBOYS_MP4)))?.color ?? null).toBe(overPicture.text)

    await fireEvent.press(chip)
    expect(sheets).toEqual([THEME_TONES.dark])
  })

  it('saves the spot and goes back when Back is pressed', async () => {
    const { unmount } = await renderPlayer({ [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_MP4.id) })
    const props = await loadedVideo()
    await start(props)
    await moveVideoTo({ props, seconds: 42 })
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }))
    expect(mockBack).toHaveBeenCalled()
    unmount()
    expect(savedSpots().at(-1)).toEqual({ position: 42, audio: AUDIO_PLAYED })
  })

  it('burns a picture subtitle into a transcode, the one way an iPhone shows one', async () => {
    jest
      .spyOn(ActionSheetIOS, 'showActionSheetWithOptions')
      .mockImplementation((options, chosen) => {
        chosen(options.options.findIndex((label) => label.startsWith(PICTURE_LANGUAGE)))
      })
    await renderPlayer({ [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_PICTURES.id) })
    const props = await loadedVideo()
    expect(props.source?.uri ?? '').toContain(APP_CLIENT_CALLS.file.path.split('/:id')[0] ?? '')
    await fireEvent.press(screen.getByRole('button', { name: 'Subtitles: Off' }))
    await waitFor(() =>
      expect(String(videoProps().source?.uri ?? '')).toContain(`${HLS_PARAMS.burn}=embedded-1`),
    )
    expect(String(videoProps().source?.uri ?? '')).toContain(
      `${HLS_PARAMS.mode}=${PLAYBACK_MODES.transcode}`,
    )
    expect(videoProps().selectedTextTrack).toEqual({ type: SelectedTrackType.DISABLED })
  })

  it('offers Skip intro over the time while the video is inside the intro, and skips past it', async () => {
    await renderPlayer({ [APP_ROUTE_PARAMS.mediaId]: String(GOOD_NEWS_MP4.id) })
    const props = await loadedVideo()
    await start(props)
    await moveVideoTo({ props, seconds: GOOD_NEWS_INTRO.start + 2 })
    await fireEvent.press(await screen.findByRole('button', { name: PLAYER_COPY.skipIntro }))
    expect(drawnVideo.seek).toHaveBeenLastCalledWith(GOOD_NEWS_INTRO.end)
    await moveVideoTo({ props, seconds: GOOD_NEWS_INTRO.end })
    expect(screen.queryByRole('button', { name: PLAYER_COPY.skipIntro })).toBeNull()
  })

  it('offers no Skip intro for a file with no intro', async () => {
    await renderPlayer({ [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_MP4.id) })
    const props = await loadedVideo()
    await start(props)
    await moveVideoTo({ props, seconds: GOOD_NEWS_INTRO.start + 2 })
    await untilIdle(shown.client)
    expect(screen.queryByRole('button', { name: PLAYER_COPY.skipIntro })).toBeNull()
  })
})
