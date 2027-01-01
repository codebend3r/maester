import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'
import {
  loadedVideo,
  mockBack,
  mockPush,
  mockServer,
  mockSetOptions,
  renderPlayer,
  setUpTouchPlayer,
  shown,
  start,
  videoProps,
} from '@/test/touchPlayer'
import {
  HTTP_METHODS,
  APP_CLIENT_CALLS,
  HLS_PARAMS,
  HLS_PATHS,
  MEDIA_TICKET_PARAM,
  PLAYBACK_MODES,
  type StreamQuality,
  VIDEO_QUALITIES,
  mediaLabel,
  toQueryString,
} from '@raven/core'
import { ACCOUNT_ACCESS_MESSAGES } from '@raven/native/headless'
import { SAVE_EVERY_S, usePlayerPrefs } from '@raven/ui/headless'
import { act, fireEvent, renderHook, screen, waitFor } from '@testing-library/react-native'
import { ActionSheetIOS } from 'react-native'
import type { OnLoadData } from 'react-native-video'
import { SelectedTrackType } from 'react-native-video'
import { STATUSES, pathWithId } from '@raven/native/testing'
import { useAccountSession } from '@/account/session'
import { SEEK_GRACE_MS } from '@/player/startUp'
import { warmUpFor } from '@/player/warmUp'
import { useAppQueries } from '@/queries/useAppQueries'
import { useAppPrefs } from '@/stores/appPrefs'
import { SCREEN_ORIENTATIONS } from '@/player/screenLock'
import { APPLE_ERROR_DOMAINS, URL_ERROR_HTTP_CODES } from '@/player/playerErrors'
import { APP_ROUTE_PARAMS, PLAY_FROM } from '@/routes'
import { NAS } from '@/test/homeServer'
import {
  BUSBOYS_MP4,
  BUSBOYS_PICTURES,
  BUSBOYS_UNSUBTITLED,
  BUSBOYS_VERTICAL,
  CUE_TEXT,
  PICTURE_LANGUAGE,
} from '@/test/playerServer'
import { drawnVideo, moveVideoTo, startVideo } from '@raven/native/testing/video'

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

const PICKS = { high720: 'high720' } as const satisfies Partial<
  Record<StreamQuality, StreamQuality>
>

describe('Player on a phone or tablet', () => {
  setUpTouchPlayer()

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

  describe("under this device's video quality", () => {
    const FILE = `${NAS.origin}${pathWithId({ path: APP_CLIENT_CALLS.file.path, id: BUSBOYS_MP4.id })}`
    const CONVERTED = toQueryString({
      [HLS_PARAMS.mode]: PLAYBACK_MODES.transcode,
      [HLS_PARAMS.quality]: PICKS.high720,
    })

    beforeEach(() => {
      usePlayerPrefs.setState({ videoQuality: VIDEO_QUALITIES.p720 })
    })
    afterEach(() => {
      usePlayerPrefs.setState({ videoQuality: VIDEO_QUALITIES.highest })
    })

    it('opens a larger file converted to the size that fits it, and says so in the picker', async () => {
      await renderPlayer({ [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_MP4.id) })
      const props = await loadedVideo()
      expect(props.source!.uri).toContain(CONVERTED)
      expect(screen.getByRole('button', { name: /720p HD \(High\)/ })).toBeTruthy()
    })

    it('steps down to the file itself when the conversion fails', async () => {
      await renderPlayer({ [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_MP4.id) })
      const props = await loadedVideo()
      await act(async () => {
        props.onError!({ error: { errorString: 'refused' } })
      })
      await waitFor(() => expect(videoProps().source?.uri).toBe(FILE))
    })

    it('plays the file as it is while this device allows no conversion', async () => {
      useAppPrefs.setState({ isTranscodeAllowed: false })
      await renderPlayer({ [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_MP4.id) })
      const props = await loadedVideo()
      expect(props.source!.uri).toBe(FILE)
    })

    it('claims the session a warm-up opened for the same size', async () => {
      jest.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response())
      const { result } = await renderHook(() => useAppQueries())
      const session = result.current!
      await warmUpFor({ session, client: shown.client })({
        mediaId: BUSBOYS_MP4.id,
        at: BUSBOYS_MP4.position,
      })
      await renderPlayer({
        [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_MP4.id),
        [APP_ROUTE_PARAMS.at]: String(BUSBOYS_MP4.position),
      })
      const props = await loadedVideo()
      expect(props.source!.uri).toContain(CONVERTED)
      expect(props.source!.uri).toContain(`${HLS_PARAMS.prepared}=`)
    })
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

  describe('the way the screen is locked', () => {
    // How the screen is locked now: the last way the player asked the navigator for.
    const lockedTo = (): unknown => mockSetOptions.mock.lastCall?.[0]

    const loadAs = async (naturalSize: OnLoadData['naturalSize']) => {
      const props = await loadedVideo()
      await act(async () =>
        props.onLoad?.({
          currentTime: 0,
          duration: BUSBOYS_MP4.duration ?? 0,
          naturalSize,
          audioTracks: [],
          textTracks: [],
          videoTracks: [],
        }),
      )
    }

    it('lies sideways for a video wider than it is tall', async () => {
      await renderPlayer({ [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_MP4.id) })
      await loadAs({ width: 1920, height: 1080, orientation: 'landscape' })
      expect(mockSetOptions).toHaveBeenCalledWith({ orientation: SCREEN_ORIENTATIONS.sideways })
      expect(mockSetOptions).not.toHaveBeenCalledWith({ orientation: SCREEN_ORIENTATIONS.upright })
    })

    it('stands upright for a video taller than it is wide, before it has loaded', async () => {
      await renderPlayer({ [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_VERTICAL.id) })
      await loadedVideo()
      expect(lockedTo()).toEqual({ orientation: SCREEN_ORIENTATIONS.upright })
      expect(mockSetOptions).not.toHaveBeenCalledWith({ orientation: SCREEN_ORIENTATIONS.sideways })
    })

    it('turns upright once a phone clip stored on its side loads as it is shown', async () => {
      await renderPlayer({ [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_MP4.id) })
      await loadAs({ width: 1080, height: 1920, orientation: 'portrait' })
      expect(lockedTo()).toEqual({ orientation: SCREEN_ORIENTATIONS.upright })
    })

    it('keeps the way it knew when the player loads without a size', async () => {
      await renderPlayer({ [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_VERTICAL.id) })
      await loadAs({ width: 0, height: 0, orientation: 'landscape' })
      expect(lockedTo()).toEqual({ orientation: SCREEN_ORIENTATIONS.upright })
    })
  })
})
