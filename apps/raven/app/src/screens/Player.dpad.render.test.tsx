import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'
import {
  CAPTION_COLOUR_VALUES,
  DEFAULT_CAPTION_STYLE,
  HTTP_METHODS,
  APP_CLIENT_CALLS,
  DEFAULT_THEME,
  DIRECT_PLAYS,
  HLS_PARAMS,
  HLS_PATHS,
  PLAYBACK_MODES,
  SESSION_KINDS,
  SESSION_PARAMS,
  THEMES,
  type PlaybackSettings,
  formatDuration,
  isRecord,
  isString,
  remainingTimeOf,
  SESSION_COPY,
} from '@raven/core'
import type { ApiForProps } from '@raven/native'
import type * as Native from '@raven/native'
import { type AppServer, KEY_ACTIONS, LONG_PRESS_NAMES, REMOTE_KEYS } from '@raven/native/headless'
import { CONTROLS_LINGER_SECONDS, PLAYBACK_MODE_NAMES, usePlayerPrefs } from '@raven/ui/headless'
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react-native'
import { StyleSheet } from 'react-native'
import type { ReactVideoProps } from 'react-native-video'
import { SelectedTrackType } from 'react-native-video'
import { type HeardRequest, pathWithId } from '@raven/native/testing'

import { BACK_ACTIONS } from '@/layouts/PlayerChrome.dpad'
import { PLAYER_COPY } from '@/layouts/playerKit'
import { APP_ROUTES, PLAY_FROM, APP_ROUTE_PARAMS } from '@/routes'
import type * as PlatformModule from '@/platform/platform'
import { Player } from '@/screens/Player'
import { useActiveServer } from '@/stores/activeServer'
import { DEFAULT_APP_PREFS, useAppPrefs } from '@/stores/appPrefs'
import { useReduceMotion } from '@/stores/reduceMotion'
import { AUDIO_SETTLE_SECONDS } from '@/player/droppedAudio'
import { NAS } from '@/test/homeServer'
import {
  BUSBOYS_DUAL,
  DUAL_CHAPTERS,
  DUAL_FRAMES,
  BUSBOYS_MP4,
  BUSBOYS_PICTURES,
  BUSBOYS_UNSUBTITLED,
  CUE_TEXT,
  DUAL_COMMENTARY,
  GOOD_NEWS_INTRO,
  GOOD_NEWS_MP4,
  HALF_LOOP_MP4,
  PICTURE_LANGUAGE,
  playerApi,
} from '@/test/playerServer'
import { GOOD_NEWS_ABOUT_HELL, SEVERANCE } from '@/test/itemServer'
import { createScreenClient, renderScreen, untilIdle } from '@/test/renderScreen'
import { appThemeOf } from '@/theme/appTheme'
import { DISPLAY_FONT } from '@/theme/fonts'
import type * as NavigationFocus from '@/test/navigationFocus'
import { askedFor, resetTestScreen } from '@/test/navigationFocus'
import type * as RemoteModule from '@/test/tvRemote'
import { holdRemote, pressRemote } from '@/test/tvRemote'
import type * as VideoMockModule from '@raven/native/testing/video'
import { drawnVideo, moveVideoTo, resetDrawnVideo, startVideo } from '@raven/native/testing/video'
import { NATIVE_EVENTS } from '@/test/nativeEvents'

const mockBack = jest.fn()
type RemoveCall = { data: { action: { type: string } }; repeat: () => void }
type PreventRemove = (isPrevented: boolean, onPrevent?: (call: RemoveCall) => void) => () => void
const mockPrevent = jest.fn<PreventRemove>(() => () => {})
const mockReplace = jest.fn()
const mockParams = jest.fn((): Record<string, string> => ({
  [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_UNSUBTITLED.id),
}))
// What the server heard, per test.
const mockServer: { heard: HeardRequest[]; directPlay: PlaybackSettings['directPlay'] } = {
  heard: [],
  directPlay: DIRECT_PLAYS.auto,
}

/**
 * The layouts pick their variant once, as they load, so the TV is set before anything does,
 * and the platform is Android TV's, whose chrome is Raven's own under the d-pad.
 */
jest.mock('react-native/Libraries/Utilities/Platform', () => {
  const platform = jest.requireActual<{ default: object }>(
    'react-native/Libraries/Utilities/Platform',
  )
  Object.defineProperty(platform.default, 'isTV', { get: () => true })
  return platform
})
jest.mock('@/platform/devicePlatform', () => {
  const { APP_PLATFORMS, DEVICE_KINDS, PLATFORM_TRAITS } =
    jest.requireActual<typeof PlatformModule>('@/platform/platform')
  return {
    DEVICE_PLATFORM: APP_PLATFORMS.androidTv,
    DEVICE_TRAITS: PLATFORM_TRAITS[APP_PLATFORMS.androidTv],
    DEVICE_INPUT: PLATFORM_TRAITS[APP_PLATFORMS.androidTv].input,
    deviceKind: () => DEVICE_KINDS.androidTv,
  }
})
jest.mock('react-native/Libraries/Components/TV/TVEventHandler', () =>
  jest.requireActual<typeof RemoteModule>('@/test/tvRemote').tvEventHandlerMock(),
)
jest.mock(
  '@/layouts/tvFocus',
  () => jest.requireActual<typeof NavigationFocus>('@/test/navigationFocus').tvFocusMocks,
)
jest.mock('react-native-video', () =>
  jest.requireActual<typeof VideoMockModule>('@raven/native/testing/video').videoModuleMock(),
)
const mockSetOptions = jest.fn()
jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  useNavigation: () => ({ setOptions: mockSetOptions }),
  usePreventRemove: (isPrevented: boolean, onPrevent?: (call: RemoveCall) => void) =>
    mockPrevent(isPrevented, onPrevent),
  useRouter: () => ({
    push: jest.fn(),
    back: mockBack,
    canGoBack: () => true,
    replace: mockReplace,
  }),
  useLocalSearchParams: () => mockParams(),
}))
const mockApi = jest.fn((_server: AppServer) =>
  playerApi({
    hear: (request) => {
      mockServer.heard = [...mockServer.heard, request]
    },
    directPlay: mockServer.directPlay,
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

const shown = { client: createScreenClient() }

let servers = 0

// How long the controls linger in the tests that watch them go, in seconds: short.
const BRIEF_LINGER_SECONDS = 0.2

const renderPlayer = async (params: Record<string, string>) => {
  mockParams.mockReturnValue(params)
  shown.client = createScreenClient()
  return renderScreen({ ui: <Player />, client: shown.client })
}

// The player's props once it has a source to play.
const loadedVideo = async (): Promise<ReactVideoProps> =>
  waitFor(() => {
    const { props } = drawnVideo
    if (props === null || props.source === undefined) throw new Error('No source yet')
    return props
  })

// Where the player's source points, or null before it has one.
const sourceUri = ({ source }: ReactVideoProps): string | null =>
  source !== undefined && typeof source.uri === 'string' ? source.uri : null

type AudioPickedProps = { count: number; picked: number | null }

// What ExoPlayer says of a file's audio tracks: which of them, by place, it picked.
const audioPicked = ({ count, picked }: AudioPickedProps) =>
  Array.from({ length: count }, (_, index) => ({ index, selected: index === picked }))

type LoadWithProps = { audioTracks: ReturnType<typeof audioPicked> }

// Fires what the player says as it opens its source, with the audio tracks it reports then.
const loadWith = async ({ audioTracks }: LoadWithProps) => {
  const { onLoad } = await loadedVideo()
  if (onLoad === undefined) throw new Error('The player hears no load')
  await act(async () => {
    onLoad({
      currentTime: 0,
      duration: BUSBOYS_MP4.duration ?? 0,
      naturalSize: { width: 1920, height: 1080, orientation: 'landscape' },
      audioTracks,
      textTracks: [],
      videoTracks: [],
    })
  })
}

// The player's props as last drawn.
const videoProps = (): ReactVideoProps => {
  const { props } = drawnVideo
  if (props === null) throw new Error('No player drawn')
  return props
}

type PlayingProps = { id: number }

const playing = async ({ id }: PlayingProps): Promise<ReactVideoProps> => {
  await renderPlayer({ [APP_ROUTE_PARAMS.mediaId]: String(id) })
  const props = await loadedVideo()
  await startVideo({ props, duration: BUSBOYS_MP4.duration ?? 0 })
  return props
}

// The time of day, and a time in the video, its length or what is left of it.
const TIMES = /^-?\d{1,2}(:\d{2}){1,2}( [AP]M)?$/i

const scrubber = () => screen.getByRole('adjustable', { name: 'Position' })

// A light theme, whose page colours would vanish over a bright picture.
const PATINA = THEMES.find((theme) => theme.name === 'Patina')?.id ?? DEFAULT_THEME

// What a drawn element is painted with.
const styleOf = (node: ReturnType<typeof screen.getByRole>) => StyleSheet.flatten(node.props.style)

// The fixture's one audio track, which every save names as the one playing.
const AUDIO_PLAYED = 0

const progressPath = pathWithId({
  path: APP_CLIENT_CALLS.saveProgress.path,
  id: BUSBOYS_UNSUBTITLED.id,
})

const savedSpots = (): unknown[] =>
  mockServer.heard
    .filter(({ method, path }) => method === HTTP_METHODS.put && path === progressPath)
    .map(({ body }) => body)

describe('Player on Android TV', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockServer.heard = []
    mockServer.directPlay = DIRECT_PLAYS.auto
    resetTestScreen()
    useReduceMotion.setState({ isReduced: true })
    useAppPrefs.setState(DEFAULT_APP_PREFS)
    resetDrawnVideo()
    usePlayerPrefs.setState({
      subtitles: { on: false, language: null },
      controlsLingerSeconds: CONTROLS_LINGER_SECONDS.initial,
      autoplay: true,
    })
    const server = { ...NAS, id: `5b2d1f0e-8c3a-4f6b-9d7e-${String(++servers).padStart(12, '0')}` }
    useActiveServer.setState({ servers: [server], activeId: server.id })
  })

  afterEach(async () => {
    await untilIdle(shown.client)
    await cleanup()
    shown.client.clear()
  })

  it("plays the file as it is under raven's own controls, not the system's", async () => {
    const props = await playing({ id: BUSBOYS_UNSUBTITLED.id })
    expect(props.controls).toBe(false)
    expect(sourceUri(props)).toBe(
      `${NAS.origin}${pathWithId({ path: APP_CLIENT_CALLS.file.path, id: BUSBOYS_UNSUBTITLED.id })}`,
    )
    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy()
    expect(scrubber()).toBeTruthy()
  })

  it("gives Pause, centred under the line, the remote's focus as the controls first appear, once", async () => {
    await playing({ id: BUSBOYS_UNSUBTITLED.id })
    const pause = () => screen.getByRole('button', { name: PLAYER_COPY.pause })
    expect(pause().props.hasTVPreferredFocus).toBe(true)
    expect(scrubber().props.hasTVPreferredFocus).toBeUndefined()
    await fireEvent(pause(), NATIVE_EVENTS.focus)
    expect(pause().props.hasTVPreferredFocus).toBe(false)
  })

  it('sets every time it shows in Young Serif', async () => {
    const props = await playing({ id: BUSBOYS_UNSUBTITLED.id })
    await moveVideoTo({ props, seconds: 100 })
    const times = screen.getAllByText(TIMES)
    expect(times.length).toBeGreaterThanOrEqual(3)
    expect(times.map((time) => styleOf(time)?.fontFamily)).toEqual(times.map(() => DISPLAY_FONT))
  })

  it("says each setting's pick on its button, in a word or two", async () => {
    await playing({ id: BUSBOYS_DUAL.id })
    const words = (name: RegExp) => within(screen.getByRole('button', { name }))
    expect(words(/^Audio: English/u).getByText('English Stereo')).toBeTruthy()
    expect(words(/^Quality: Direct play/u).getByText('Original')).toBeTruthy()
    expect(screen.queryByText(PLAYER_COPY.quality)).toBeNull()
  })

  it('says a film with no title art once, on the bar, and a show over its episode', async () => {
    await playing({ id: BUSBOYS_UNSUBTITLED.id })
    expect(screen.getAllByText(/^Busboys/u)).toHaveLength(1)
    await cleanup()
    await playing({ id: GOOD_NEWS_MP4.id })
    expect(await screen.findByText(SEVERANCE.title)).toBeTruthy()
    expect(screen.getByText(GOOD_NEWS_ABOUT_HELL.title)).toBeTruthy()
  })

  it('draws no Back of its own, since the remote has one', async () => {
    await playing({ id: BUSBOYS_UNSUBTITLED.id })
    expect(screen.queryByRole('button', { name: PLAYER_COPY.leave })).toBeNull()
  })

  it('says how long is left at the end of the line, and when that is', async () => {
    const props = await playing({ id: BUSBOYS_UNSUBTITLED.id })
    await moveVideoTo({ props, seconds: 100 })
    const length = BUSBOYS_MP4.duration ?? 0
    expect(screen.getByText(remainingTimeOf({ position: 100, length }))).toBeTruthy()
    expect(screen.getByText(/^Ends \d{1,2}:\d{2}/u)).toBeTruthy()
  })

  it('stands the time over the line only while the remote is on it', async () => {
    const props = await playing({ id: BUSBOYS_UNSUBTITLED.id })
    await moveVideoTo({ props, seconds: 100 })
    const times = () => screen.getAllByText(formatDuration(100)).length
    expect(times()).toBe(1)
    await fireEvent(scrubber(), NATIVE_EVENTS.focus)
    expect(times()).toBe(2)
    await fireEvent(scrubber(), NATIVE_EVENTS.blur)
    expect(times()).toBe(1)
  })

  it('says which chapter plays, and opens them over the bar on the one playing', async () => {
    const props = await playing({ id: BUSBOYS_DUAL.id })
    await moveVideoTo({ props, seconds: 100 })
    const place = PLAYER_COPY.chapterPlace({ place: 2, count: DUAL_CHAPTERS.length })
    const chapters = await screen.findByRole('button', { name: `Chapters: ${place}` })
    expect(within(chapters).getByText(place)).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^The Depot/u })).toBeNull()
    await fireEvent.press(chapters)
    const playingNow = screen.getByRole('button', { name: /^The Depot/u })
    expect(playingNow.props.accessibilityState).toMatchObject({ selected: true })
    await fireEvent.press(screen.getByRole('button', { name: /^Chapter 3/u }))
    expect(drawnVideo.seek).toHaveBeenLastCalledWith(DUAL_CHAPTERS[2].start)
    expect(screen.queryByRole('button', { name: /^The Depot/u })).toBeNull()
  })

  it('folds the chapters on Back, with the remote on their button and the controls still up', async () => {
    await playing({ id: BUSBOYS_DUAL.id })
    const name = /^Chapters: /u
    await fireEvent.press(await screen.findByRole('button', { name }))
    const [isPrevented, onPrevent] = mockPrevent.mock.calls.at(-1)!
    expect(isPrevented).toBe(true)
    await act(async () => {
      onPrevent!({ data: { action: { type: BACK_ACTIONS.goBack } }, repeat: jest.fn() })
    })
    expect(screen.queryByRole('button', { name: /^The Depot/u })).toBeNull()
    expect(screen.getByRole('button', { name })).toBeTruthy()
    expect(askedFor().at(-1)).toMatch(name)
  })

  it('seeks ten seconds either way as the d-pad presses left and right on the scrubber, and further when pressed quickly', async () => {
    const props = await playing({ id: BUSBOYS_UNSUBTITLED.id })
    await moveVideoTo({ props, seconds: 100 })
    await fireEvent(scrubber(), NATIVE_EVENTS.focus)
    await pressRemote({ key: REMOTE_KEYS.right })
    expect(drawnVideo.seek).toHaveBeenLastCalledWith(110)
    await pressRemote({ key: REMOTE_KEYS.left })
    expect(drawnVideo.seek).toHaveBeenLastCalledWith(100)
    // The web's ladder: a second and a third quick press the same way go 20 and then 30.
    await pressRemote({ key: REMOTE_KEYS.left })
    expect(drawnVideo.seek).toHaveBeenLastCalledWith(80)
    await pressRemote({ key: REMOTE_KEYS.left })
    expect(drawnVideo.seek).toHaveBeenLastCalledWith(50)
    expect(drawnVideo.seek).toHaveBeenCalledTimes(4)
  })

  it('keeps the focus on the scrubber as left and right are pressed, so the system never carries it off the line', async () => {
    await playing({ id: BUSBOYS_UNSUBTITLED.id })
    const guide = (() => {
      let at = scrubber().parent
      while (at !== null && at.props.trapFocusLeft === undefined) at = at.parent
      return at
    })()
    expect(guide?.props).toMatchObject({ trapFocusLeft: true, trapFocusRight: true })
  })

  it('moves along the buttons, not the video, once the focus has left the scrubber', async () => {
    await playing({ id: BUSBOYS_UNSUBTITLED.id })
    await fireEvent(scrubber(), NATIVE_EVENTS.focus)
    await fireEvent(scrubber(), NATIVE_EVENTS.blur)
    await pressRemote({ key: REMOTE_KEYS.right })
    expect(drawnVideo.seek).not.toHaveBeenCalled()
  })

  it('plays and pauses from the remote and from the Pause button', async () => {
    await playing({ id: BUSBOYS_UNSUBTITLED.id })
    expect(videoProps().paused).toBe(false)
    await pressRemote({ key: REMOTE_KEYS.playPause })
    expect(videoProps().paused).toBe(true)
    await fireEvent.press(screen.getByRole('button', { name: 'Play' }))
    expect(videoProps().paused).toBe(false)
    await fireEvent.press(screen.getByRole('button', { name: 'Pause' }))
    expect(videoProps().paused).toBe(true)
  })

  it('hides the controls as the video plays and brings them back on a press', async () => {
    usePlayerPrefs.setState({ controlsLingerSeconds: BRIEF_LINGER_SECONDS })
    const props = await playing({ id: BUSBOYS_UNSUBTITLED.id })
    await moveVideoTo({ props, seconds: 100 })
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Pause' })).toBeNull())
    expect(screen.getByRole('button', { name: 'Show the controls' })).toBeTruthy()
    // Hidden, left and right still skip, and the press brings the controls back.
    await pressRemote({ key: REMOTE_KEYS.left })
    expect(drawnVideo.seek).toHaveBeenLastCalledWith(90)
    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy()
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Pause' })).toBeNull())
    await pressRemote({ key: REMOTE_KEYS.down })
    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy()
  })

  it('clears the controls after the linger while the video is paused', async () => {
    usePlayerPrefs.setState({ controlsLingerSeconds: BRIEF_LINGER_SECONDS })
    await playing({ id: BUSBOYS_UNSUBTITLED.id })
    await pressRemote({ key: REMOTE_KEYS.playPause })
    expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy()
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Play' })).toBeNull())
    await pressRemote({ key: REMOTE_KEYS.down })
    expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy()
  })

  it('clears the controls on the first Back and lets the second leave', async () => {
    await playing({ id: BUSBOYS_UNSUBTITLED.id })
    await pressRemote({ key: REMOTE_KEYS.playPause })
    expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy()
    const lastCall = () => mockPrevent.mock.calls.at(-1)!
    expect(lastCall()[0]).toBe(true)
    await act(async () => {
      lastCall()[1]!({ data: { action: { type: BACK_ACTIONS.goBack } }, repeat: jest.fn() })
    })
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Play' })).toBeNull())
    expect(lastCall()[0]).toBe(false)
  })

  it("plays a file with a text track as it is and hands the track to ExoPlayer to draw in this device's look", async () => {
    usePlayerPrefs.setState({ subtitles: { on: true, language: null } })
    const props = await playing({ id: BUSBOYS_MP4.id })
    expect(sourceUri(props)).toBe(
      `${NAS.origin}${pathWithId({ path: APP_CLIENT_CALLS.file.path, id: BUSBOYS_MP4.id })}`,
    )
    expect(props.selectedTextTrack).toEqual({ type: SelectedTrackType.INDEX, value: 0 })
    expect(props.subtitleStyle).toMatchObject({
      color: CAPTION_COLOUR_VALUES[DEFAULT_CAPTION_STYLE.colour],
      fontFamily: DISPLAY_FONT,
    })
    expect(screen.getByRole('button', { name: 'Subtitles: English' })).toBeTruthy()
    // The cues are the player's own, on its own clock: Raven draws none over it.
    await moveVideoTo({ props, seconds: 15 })
    expect(screen.queryByText(CUE_TEXT)).toBeNull()
  })

  it("keeps its buttons and the lists they open in the player's own colours under Patina", async () => {
    usePlayerPrefs.setState({ subtitles: { on: true, language: null } })
    useAppPrefs.setState({ theme: PATINA })
    const { palette, overPicture } = appThemeOf(PATINA)
    await playing({ id: BUSBOYS_MP4.id })

    const chip = screen.getByRole('button', { name: 'Subtitles: English' })
    expect(overPicture.quiet).not.toBe(palette.quiet)
    expect(overPicture.text).not.toBe(palette.text)
    const fillOf = (name: string) =>
      styleOf(screen.getByRole('button', { name }))?.backgroundColor ?? null
    ;['Subtitles: English', 'Pause'].forEach((name) => {
      // Clear over the picture until the remote is on it.
      expect(fillOf(name)).toBeNull()
      expect(within(screen.getByRole('button', { name })).queryByText(name)).toBeNull()
    })
    const left = remainingTimeOf({
      position: BUSBOYS_MP4.position,
      length: BUSBOYS_MP4.duration ?? 0,
    })
    expect(styleOf(screen.getByText(left))?.color ?? null).toBe(overPicture.text)

    await fireEvent(chip, NATIVE_EVENTS.focus)
    expect(fillOf('Subtitles: English')).toBe(overPicture.text)
    await fireEvent.press(screen.getByRole('button', { name: 'Subtitles: English' }))
    const list = screen.getByLabelText(PLAYER_COPY.subtitles)
    expect(styleOf(list)?.backgroundColor ?? null).toBe(overPicture.ground)
    expect(
      styleOf(within(list).getByRole('header', { name: PLAYER_COPY.subtitles }))?.color ?? null,
    ).toBe(overPicture.muted)
  })

  it('steps down to the remux when ExoPlayer plays the file without any of its sound', async () => {
    await renderPlayer({ [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_UNSUBTITLED.id) })
    await loadWith({ audioTracks: audioPicked({ count: 1, picked: null }) })
    await moveVideoTo({ props: videoProps(), seconds: 1 })
    const master = pathWithId({ path: HLS_PATHS.master, id: BUSBOYS_UNSUBTITLED.id })
    await waitFor(() =>
      expect(sourceUri(videoProps())).toBe(
        `${NAS.origin}${master}?${HLS_PARAMS.mode}=${PLAYBACK_MODES.remux}&${HLS_PARAMS.start}=1`,
      ),
    )
  })

  it('judges the audio once the asked track has settled, not from the pick reported at load', async () => {
    usePlayerPrefs.setState({ audioLanguage: DUAL_COMMENTARY.language })
    await renderPlayer({ [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_DUAL.id) })
    expect((await loadedVideo()).selectedAudioTrack).toEqual({
      type: SelectedTrackType.INDEX,
      value: DUAL_COMMENTARY.index,
    })
    // ExoPlayer reports its own first pick as it loads, and the asked one once it has applied it.
    await loadWith({ audioTracks: audioPicked({ count: 2, picked: 0 }) })
    await act(async () => {
      videoProps().onAudioTracks!({
        audioTracks: audioPicked({ count: 2, picked: DUAL_COMMENTARY.index }),
      })
    })
    await moveVideoTo({ props: videoProps(), seconds: 1 })
    await moveVideoTo({ props: videoProps(), seconds: 2 })
    expect(sourceUri(videoProps())).toBe(
      `${NAS.origin}${pathWithId({ path: APP_CLIENT_CALLS.file.path, id: BUSBOYS_DUAL.id })}`,
    )
  })

  it('waits for the settled track when the first progress comes before it, as ExoPlayer sends them', async () => {
    usePlayerPrefs.setState({ audioLanguage: DUAL_COMMENTARY.language })
    await renderPlayer({ [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_DUAL.id) })
    await loadWith({ audioTracks: audioPicked({ count: 2, picked: 0 }) })
    // The progress handler starts before the load is reported, so a tick comes first.
    await moveVideoTo({ props: videoProps(), seconds: 1 })
    await act(async () => {
      videoProps().onAudioTracks!({
        audioTracks: audioPicked({ count: 2, picked: DUAL_COMMENTARY.index }),
      })
    })
    await moveVideoTo({ props: videoProps(), seconds: 1.5 })
    expect(sourceUri(videoProps())).toBe(
      `${NAS.origin}${pathWithId({ path: APP_CLIENT_CALLS.file.path, id: BUSBOYS_DUAL.id })}`,
    )
  })

  it('steps down once the asked track has had its time to settle and never did', async () => {
    usePlayerPrefs.setState({ audioLanguage: DUAL_COMMENTARY.language })
    await renderPlayer({ [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_DUAL.id) })
    await loadWith({ audioTracks: audioPicked({ count: 2, picked: 0 }) })
    await moveVideoTo({ props: videoProps(), seconds: 1 })
    const file = `${NAS.origin}${pathWithId({ path: APP_CLIENT_CALLS.file.path, id: BUSBOYS_DUAL.id })}`
    expect(sourceUri(videoProps())).toBe(file)
    await moveVideoTo({ props: videoProps(), seconds: 1 + AUDIO_SETTLE_SECONDS })
    await waitFor(() => expect(sourceUri(videoProps())).not.toBe(file))
  })

  it('keeps playing the original file the server forces, sound or none', async () => {
    mockServer.directPlay = DIRECT_PLAYS.force
    await renderPlayer({ [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_UNSUBTITLED.id) })
    await loadWith({ audioTracks: audioPicked({ count: 1, picked: null }) })
    await moveVideoTo({ props: videoProps(), seconds: 1 })
    expect(sourceUri(videoProps())).toBe(
      `${NAS.origin}${pathWithId({ path: APP_CLIENT_CALLS.file.path, id: BUSBOYS_UNSUBTITLED.id })}`,
    )
    expect(screen.queryByText(SESSION_COPY.exhausted)).toBeNull()
  })

  it('lets a seek go that comes before the video has loaded', async () => {
    await renderPlayer({ [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_UNSUBTITLED.id) })
    await loadedVideo()
    await fireEvent(scrubber(), NATIVE_EVENTS.focus)
    await pressRemote({ key: REMOTE_KEYS.right })
    expect(drawnVideo.seek).not.toHaveBeenCalled()
    expect(scrubber().props.accessibilityValue.now).toBe(BUSBOYS_UNSUBTITLED.position)
  })

  it('gives Pause the focus back when a press catches the controls fading out', async () => {
    useReduceMotion.setState({ isReduced: false })
    usePlayerPrefs.setState({ controlsLingerSeconds: BRIEF_LINGER_SECONDS })
    const props = await playing({ id: BUSBOYS_UNSUBTITLED.id })
    await moveVideoTo({ props, seconds: 100 })
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Show the controls' })).toBeTruthy(),
    )
    const asked = askedFor().length
    await pressRemote({ key: REMOTE_KEYS.down })
    expect(askedFor().slice(asked)).toContain(PLAYER_COPY.pause)
  })

  it('saves the spot as the player is left', async () => {
    const { unmount } = await renderPlayer({
      [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_UNSUBTITLED.id),
    })
    const props = await loadedVideo()
    await startVideo({ props, duration: BUSBOYS_MP4.duration ?? 0 })
    await moveVideoTo({ props, seconds: 42 })
    unmount()
    await waitFor(() => expect(savedSpots().at(-1)).toEqual({ position: 42, audio: AUDIO_PLAYED }))
  })

  // Where the next episode's play goes, in the current one's place.
  const nextHref = {
    pathname: APP_ROUTES.play,
    params: {
      [APP_ROUTE_PARAMS.mediaId]: String(HALF_LOOP_MP4.id),
      [SESSION_PARAMS.session]: SESSION_KINDS.show,
    },
  }

  it("offers an episode's next on Next, which plays it in this one's place", async () => {
    await playing({ id: GOOD_NEWS_MP4.id })
    const next = await screen.findByRole('button', {
      name: `${PLAYER_COPY.next} S01E02 Half Loop`,
    })
    await fireEvent.press(next)
    expect(mockReplace).toHaveBeenCalledWith(nextHref)
    expect(mockBack).not.toHaveBeenCalled()
  })

  it("heads an episode as the web's player does: its name, its season and number, with no heart and nothing of what plays next until the credits", async () => {
    await playing({ id: GOOD_NEWS_MP4.id })
    expect(await screen.findByText(GOOD_NEWS_MP4.item?.title ?? '')).toBeTruthy()
    expect(screen.getByText(/^S01 · E01/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Favourite' })).toBeNull()
    await screen.findByRole('button', { name: `${PLAYER_COPY.next} S01E02 Half Loop` })
    expect(screen.queryByText(PLAYER_COPY.upNext)).toBeNull()
  })

  // Moves the player's clock to `secondsFromEnd` before the video's end.
  const playTo = async (secondsFromEnd: number) => {
    const length = BUSBOYS_MP4.duration ?? 0
    await act(async () =>
      videoProps().onProgress?.({
        currentTime: length - secondsFromEnd,
        playableDuration: length,
        seekableDuration: length,
      }),
    )
  }

  it("offers what plays next on a card in the video's last seconds, counting down to it", async () => {
    await playing({ id: GOOD_NEWS_MP4.id })
    await screen.findByRole('button', { name: `${PLAYER_COPY.next} S01E02 Half Loop` })
    await playTo(5)
    expect(screen.getByText(PLAYER_COPY.upNext)).toBeTruthy()
    expect(screen.getByText(/S01 · E02 · Half Loop$/)).toBeTruthy()
    expect(screen.getByText(PLAYER_COPY.playsIn(5))).toBeTruthy()
    expect(mockReplace).not.toHaveBeenCalled()
    await playTo(0)
    expect(mockReplace).toHaveBeenCalledTimes(1)
    expect(mockReplace).toHaveBeenCalledWith(nextHref)
  })

  it('puts the card away on Watch credits and plays on from Play now', async () => {
    await playing({ id: GOOD_NEWS_MP4.id })
    await screen.findByRole('button', { name: `${PLAYER_COPY.next} S01E02 Half Loop` })
    await playTo(5)
    await fireEvent.press(screen.getByRole('button', { name: PLAYER_COPY.watchCredits }))
    expect(screen.queryByText(PLAYER_COPY.upNext)).toBeNull()
    await playTo(0)
    expect(mockReplace).not.toHaveBeenCalled()
  })

  it('waits on the card for a press with autoplay off', async () => {
    usePlayerPrefs.setState({ autoplay: false })
    await playing({ id: GOOD_NEWS_MP4.id })
    await screen.findByRole('button', { name: `${PLAYER_COPY.next} S01E02 Half Loop` })
    await playTo(0)
    expect(mockReplace).not.toHaveBeenCalled()
    await fireEvent.press(screen.getByRole('button', { name: PLAYER_COPY.playNow }))
    expect(mockReplace).toHaveBeenCalledWith(nextHref)
  })

  it('plays the next episode by itself once this one ends, while autoplay is on', async () => {
    const props = await playing({ id: GOOD_NEWS_MP4.id })
    await screen.findByRole('button', { name: `${PLAYER_COPY.next} S01E02 Half Loop` })
    if (props.onEnd === undefined) throw new Error('The player hears no end')
    await act(async () => props.onEnd?.())
    expect(mockReplace).toHaveBeenCalledTimes(1)
    expect(mockReplace).toHaveBeenCalledWith(nextHref)
  })

  it('waits on Next at the end with autoplay off', async () => {
    usePlayerPrefs.setState({ autoplay: false })
    const props = await playing({ id: GOOD_NEWS_MP4.id })
    await screen.findByRole('button', { name: `${PLAYER_COPY.next} S01E02 Half Loop` })
    await act(async () => props.onEnd?.())
    expect(mockReplace).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: PLAYER_COPY.play })).toBeTruthy()
  })

  it("offers nothing after a show's last episode, nor after a film", async () => {
    await playing({ id: HALF_LOOP_MP4.id })
    await untilIdle(shown.client)
    expect(screen.queryByRole('button', { name: /^Next episode/u })).toBeNull()
    expect(
      mockServer.heard.some(({ path }) =>
        path.startsWith(
          pathWithId({ path: APP_CLIENT_CALLS.nextInSession.path, id: HALF_LOOP_MP4.id }),
        ),
      ),
    ).toBe(true)
    await cleanup()
    mockServer.heard = []
    await playing({ id: BUSBOYS_UNSUBTITLED.id })
    await untilIdle(shown.client)
    expect(screen.queryByRole('button', { name: /^Next episode/u })).toBeNull()
    expect(
      mockServer.heard.some(({ path }) =>
        path.startsWith(
          pathWithId({ path: APP_CLIENT_CALLS.nextInSession.path, id: BUSBOYS_UNSUBTITLED.id }),
        ),
      ),
    ).toBe(false)
  })

  // Longer than the hold's first step, so its speed has climbed to 3×.
  const HOLD_CLIMB_MS = 1_800

  it('shows the speed and the time of a held right over a still picture, and plays on from there', async () => {
    const props = await playing({ id: BUSBOYS_UNSUBTITLED.id })
    await moveVideoTo({ props, seconds: 100 })
    await fireEvent(scrubber(), NATIVE_EVENTS.focus)
    // The hold goes by the clock, which the test turns, so a slow machine never runs it on further.
    const pressedAt = Date.now()
    const clock = jest.spyOn(Date, 'now').mockReturnValue(pressedAt)
    await holdRemote({ key: LONG_PRESS_NAMES.longRight, eventKeyAction: KEY_ACTIONS.down })
    expect(screen.getByLabelText(PLAYER_COPY.runForward(2))).toBeTruthy()
    expect(videoProps().paused).toBe(true)
    clock.mockReturnValue(pressedAt + HOLD_CLIMB_MS)
    expect(await screen.findByLabelText(PLAYER_COPY.runForward(3))).toBeTruthy()
    expect(screen.getByText(PLAYER_COPY.rate(3))).toBeTruthy()
    expect(drawnVideo.seek).not.toHaveBeenCalled()
    const held = scrubber().props.accessibilityValue.now
    expect(held).toBeGreaterThan(130)
    // The time over the thumb and the one at the line's start say the same spot.
    expect(screen.getAllByText(formatDuration(held)).length).toBeGreaterThan(0)
    await holdRemote({ key: LONG_PRESS_NAMES.longRight, eventKeyAction: KEY_ACTIONS.up })
    expect(drawnVideo.seek).toHaveBeenCalledTimes(1)
    expect(videoProps().paused).toBe(false)
    expect(screen.queryByText(PLAYER_COPY.rate(3))).toBeNull()
    clock.mockRestore()
  })

  // Which of a video's frames a picture's address names.
  const FRAME_INDEX = /\/frames\/(\d+)/u

  type FramePicture = { uri: string }

  const isFramePicture = (source: unknown): source is FramePicture =>
    isRecord(source) && isString(source.uri) && FRAME_INDEX.test(source.uri)

  it("runs a held right along the video's own frames once the server has them, and nothing else", async () => {
    const props = await playing({ id: BUSBOYS_DUAL.id })
    await moveVideoTo({ props, seconds: 100 })
    await untilIdle(shown.client)
    await fireEvent(scrubber(), NATIVE_EVENTS.focus)
    const clock = jest.spyOn(Date, 'now').mockReturnValue(Date.now())
    await holdRemote({ key: LONG_PRESS_NAMES.longRight, eventKeyAction: KEY_ACTIONS.down })
    const frames = screen.container
      .queryAll(({ props: { source } }) => isFramePicture(source))
      .map(({ props: { source } }) => (isFramePicture(source) ? source.uri : ''))
    // The one at 1:40 in the middle, two either side, and two more past each end read ahead.
    expect(frames.map((uri) => Number(FRAME_INDEX.exec(uri)?.[1] ?? NaN))).toEqual([
      6, 7, 8, 9, 10, 11, 12, 13, 14,
    ])
    expect(frames[0]).toContain(DUAL_FRAMES.version)
    expect(screen.getAllByLabelText(PLAYER_COPY.runForward(2))).toHaveLength(1)
    await holdRemote({ key: LONG_PRESS_NAMES.longRight, eventKeyAction: KEY_ACTIONS.up })
    expect(drawnVideo.seek).toHaveBeenCalledTimes(1)
    expect(screen.queryByLabelText(PLAYER_COPY.runForward(2))).toBeNull()
    clock.mockRestore()
  })

  it('stays paused on the new spot when the video was paused before the hold', async () => {
    const props = await playing({ id: BUSBOYS_UNSUBTITLED.id })
    await moveVideoTo({ props, seconds: 100 })
    await fireEvent.press(screen.getByRole('button', { name: PLAYER_COPY.pause }))
    await fireEvent(scrubber(), NATIVE_EVENTS.focus)
    await holdRemote({ key: LONG_PRESS_NAMES.longLeft, eventKeyAction: KEY_ACTIONS.down })
    expect(screen.getByLabelText(PLAYER_COPY.holdBack(2))).toBeTruthy()
    await holdRemote({ key: LONG_PRESS_NAMES.longLeft, eventKeyAction: KEY_ACTIONS.up })
    expect(drawnVideo.seek).toHaveBeenCalledTimes(1)
    expect(videoProps().paused).toBe(true)
  })

  it('runs from Pause, where a paused video has the remote, and stays paused', async () => {
    const props = await playing({ id: BUSBOYS_UNSUBTITLED.id })
    await moveVideoTo({ props, seconds: 100 })
    await fireEvent.press(screen.getByRole('button', { name: PLAYER_COPY.pause }))
    await holdRemote({ key: LONG_PRESS_NAMES.longRight, eventKeyAction: KEY_ACTIONS.down })
    expect(screen.getByLabelText(PLAYER_COPY.runForward(2))).toBeTruthy()
    await holdRemote({ key: LONG_PRESS_NAMES.longRight, eventKeyAction: KEY_ACTIONS.up })
    expect(drawnVideo.seek).toHaveBeenCalledTimes(1)
    expect(videoProps().paused).toBe(true)
  })

  it('leaves every other key alone while one is held, and seeks once', async () => {
    const props = await playing({ id: BUSBOYS_UNSUBTITLED.id })
    await moveVideoTo({ props, seconds: 100 })
    await fireEvent(scrubber(), NATIVE_EVENTS.focus)
    await holdRemote({ key: LONG_PRESS_NAMES.longRight, eventKeyAction: KEY_ACTIONS.down })
    await pressRemote({ key: REMOTE_KEYS.playPause })
    await fireEvent.press(scrubber())
    await pressRemote({ key: REMOTE_KEYS.rewind })
    await holdRemote({ key: LONG_PRESS_NAMES.longLeft, eventKeyAction: KEY_ACTIONS.down })
    await holdRemote({ key: LONG_PRESS_NAMES.longLeft, eventKeyAction: KEY_ACTIONS.up })
    expect(screen.getByLabelText(PLAYER_COPY.runForward(2))).toBeTruthy()
    expect(drawnVideo.seek).not.toHaveBeenCalled()
    await holdRemote({ key: LONG_PRESS_NAMES.longRight, eventKeyAction: KEY_ACTIONS.up })
    expect(drawnVideo.seek).toHaveBeenCalledTimes(1)
    expect(videoProps().paused).toBe(false)
  })

  it('says how far each skip went as it climbs, +10, +20 and back -10', async () => {
    const props = await playing({ id: BUSBOYS_UNSUBTITLED.id })
    await moveVideoTo({ props, seconds: 100 })
    await fireEvent(scrubber(), NATIVE_EVENTS.focus)
    await pressRemote({ key: REMOTE_KEYS.right })
    expect(screen.getByText('+10')).toBeTruthy()
    await pressRemote({ key: REMOTE_KEYS.right })
    expect(screen.getByText('+20')).toBeTruthy()
    expect(screen.queryByText('+10')).toBeNull()
    await pressRemote({ key: REMOTE_KEYS.left })
    expect(screen.getByText('-10')).toBeTruthy()
  })

  it('keeps the controls up while right is held, and lets them linger once it comes up', async () => {
    const props = await playing({ id: BUSBOYS_UNSUBTITLED.id })
    await moveVideoTo({ props, seconds: 100 })
    // A hold seeks from the line, which has the focus as the controls appear.
    await fireEvent(scrubber(), NATIVE_EVENTS.focus)
    await holdRemote({ key: LONG_PRESS_NAMES.longRight, eventKeyAction: KEY_ACTIONS.down })
    // The linger goes short only once the key is down, so nothing can fade before the hold.
    await act(async () => usePlayerPrefs.setState({ controlsLingerSeconds: BRIEF_LINGER_SECONDS }))
    await new Promise<void>((resolve) =>
      setTimeout(() => resolve(), BRIEF_LINGER_SECONDS * 1000 * 3),
    )
    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy()
    await holdRemote({ key: LONG_PRESS_NAMES.longRight, eventKeyAction: KEY_ACTIONS.up })
    expect(drawnVideo.seek).toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy()
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Pause' })).toBeNull())
  })

  it('says the time of day on one line, and how the video plays, in the top right', async () => {
    await playing({ id: BUSBOYS_UNSUBTITLED.id })
    const corner = screen.getByLabelText(new RegExp(`, ${PLAYBACK_MODE_NAMES.direct}$`, 'u'))
    expect(corner.props.accessibilityLabel).toMatch(/^\d{1,2}:\d{2}/u)
    const clock = within(corner).getByText(/^\d{1,2}:\d{2}/u)
    expect(clock.props.numberOfLines).toBe(1)
    // Nothing holds the corner to a width, so the widest time of day is never cut short.
    expect(StyleSheet.flatten(corner.props.style)?.flexShrink).toBe(0)
    expect(StyleSheet.flatten(corner.props.style)?.maxWidth).toBeUndefined()
  })

  it("opens under raven's mark and a spinner, with no words on screen, until the video loads", async () => {
    await renderPlayer({ [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_UNSUBTITLED.id) })
    const props = await loadedVideo()
    expect(screen.getByRole('progressbar', { name: PLAYER_COPY.opening })).toBeTruthy()
    expect(screen.queryByText('Starting')).toBeNull()
    await startVideo({ props, duration: BUSBOYS_MP4.duration ?? 0 })
    expect(screen.queryByRole('progressbar', { name: PLAYER_COPY.opening })).toBeNull()
  })

  it('starts at the very beginning when asked to, past the spot the server saved', async () => {
    await renderPlayer({
      [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_UNSUBTITLED.id),
      [APP_ROUTE_PARAMS.from]: PLAY_FROM.start,
    })
    const props = await loadedVideo()
    expect(BUSBOYS_UNSUBTITLED.position).toBeGreaterThan(0)
    expect(props.source?.startPosition ?? null).toBe(0)
  })

  it("offers the file's picture subtitles in direct play and hands the pick to ExoPlayer to draw", async () => {
    const props = await playing({ id: BUSBOYS_PICTURES.id })
    expect(props.selectedTextTrack).toEqual({ type: SelectedTrackType.DISABLED })
    await fireEvent.press(screen.getByRole('button', { name: 'Subtitles: Off' }))
    const list = screen.getByLabelText(PLAYER_COPY.subtitles)
    const picture = within(list)
      .getAllByRole('button')
      .find((option) => String(option.props.accessibilityLabel).startsWith(PICTURE_LANGUAGE))
    if (picture === undefined) throw new Error('The picture track is not offered')
    await fireEvent.press(picture)
    expect(videoProps().selectedTextTrack).toEqual({ type: SelectedTrackType.INDEX, value: 1 })
  })

  it('offers Skip intro on a card that takes the remote as the intro starts, and skips past it', async () => {
    const props = await playing({ id: GOOD_NEWS_MP4.id })
    await moveVideoTo({ props, seconds: GOOD_NEWS_INTRO.start + 2 })
    const skip = await screen.findByRole('button', { name: PLAYER_COPY.skipIntro })
    expect(askedFor()).toContain(PLAYER_COPY.skipIntro)
    await fireEvent.press(skip)
    expect(drawnVideo.seek).toHaveBeenLastCalledWith(GOOD_NEWS_INTRO.end)
  })

  it('keeps Skip intro with the controls once the prompt is over, and drops it past the intro', async () => {
    const props = await playing({ id: GOOD_NEWS_MP4.id })
    await moveVideoTo({ props, seconds: GOOD_NEWS_INTRO.start + 20 })
    expect(await screen.findByRole('button', { name: PLAYER_COPY.skipIntro })).toBeTruthy()
    await moveVideoTo({ props, seconds: GOOD_NEWS_INTRO.end + 5 })
    expect(screen.queryByRole('button', { name: PLAYER_COPY.skipIntro })).toBeNull()
  })

  it('offers no Skip intro for a file with no intro', async () => {
    const props = await playing({ id: BUSBOYS_UNSUBTITLED.id })
    await moveVideoTo({ props, seconds: GOOD_NEWS_INTRO.start + 2 })
    await untilIdle(shown.client)
    expect(screen.queryByRole('button', { name: PLAYER_COPY.skipIntro })).toBeNull()
  })
})
