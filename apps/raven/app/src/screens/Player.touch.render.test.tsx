import { describe, expect, it, jest } from '@jest/globals'
import {
  HIDDEN,
  LANDSCAPE_WINDOW,
  LEFT,
  NARROW_WINDOW,
  PORTRAIT_WINDOW,
  RIGHT,
  loadedVideo,
  mockReplace,
  mockWindow,
  renderPlayer,
  setUpTouchPlayer,
  shown,
  start,
  styleOf,
  surface,
  videoProps,
} from '@/test/touchPlayer'
import {
  DEFAULT_THEME,
  DOUBLE_TAP_MS,
  PLAYBACK_MODES,
  THEMES,
  THEME_TONES,
  mediaLabel,
} from '@raven/core'
import {
  CONTROLS_LINGER_SECONDS,
  PLAYBACK_MODE_NAMES,
  PLAY_REPEAT_COPY,
  usePlayerPrefs,
} from '@raven/ui/headless'
import { sleep } from '@shared/http'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native'
import { ActionSheetIOS, StyleSheet } from 'react-native'
import { PICTURE_FRAME_TEST_ID } from '@/layouts/PlayerChrome.touch'
import { TITLE_LINES } from '@/layouts/PlayerChromeStyles.touch'
import { TRANSPORT_BAR_TEST_ID } from '@/layouts/PlayerBar.touch'
import { REPEAT_RING_TEST_ID } from '@/layouts/PlayerButtons.touch'
import {
  HOLD_AREA_TEST_ID,
  PLAY_STATE_TEST_IDS,
  TAP_AREA_TEST_ID,
} from '@/layouts/PlayerMark.touch'
import { PLAYER_SHADE_TEST_ID } from '@/layouts/PlayerShade'
import { PLAYER_COPY, SKIP_SECONDS } from '@/layouts/playerKit'
import { APP_ROUTE_PARAMS } from '@/routes'
import { useAppPrefs } from '@/stores/appPrefs'
import { BUSBOYS_MP4, BUSBOYS_VERTICAL, GOOD_NEWS_INTRO, GOOD_NEWS_MP4 } from '@/test/playerServer'
import { untilIdle } from '@/test/renderScreen'
import { SIZES, appThemeOf } from '@/theme/appTheme'
import { DISPLAY_FONT } from '@/theme/fonts'
import { drawnVideo, moveVideoTo } from '@raven/native/testing/video'

// The corner's time of day, whatever the hour.
const CLOCK = /^\d{1,2}:\d{2}/
// That and every time in the video, each alone.
const TIMES = /^\d{1,2}(:\d{2}){1,2}( [AP]M)?$/i

// The size of the time of day in the corner, found by the play mode its label ends on.
const cornerClockSize = () => {
  const corner = screen.getByLabelText(new RegExp(`${PLAYBACK_MODE_NAMES[PLAYBACK_MODES.direct]}$`))
  return styleOf(within(corner).getByText(CLOCK))?.fontSize ?? null
}

// A light theme, whose page colours would vanish over a bright picture.
const PATINA = THEMES.find((theme) => theme.name === 'Patina')?.id ?? DEFAULT_THEME

describe("Player's controls on a phone or tablet", () => {
  setUpTouchPlayer()

  it('skips ten seconds either way from where the video is', async () => {
    await renderPlayer({ [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_MP4.id) })
    const props = await loadedVideo()
    await start(props)
    await moveVideoTo({ props, seconds: 100 })
    await fireEvent.press(screen.getByRole('button', { name: PLAYER_COPY.forward(SKIP_SECONDS) }))
    expect(drawnVideo.seek).toHaveBeenLastCalledWith(110)
    await fireEvent.press(screen.getByRole('button', { name: PLAYER_COPY.back(SKIP_SECONDS) }))
    expect(drawnVideo.seek).toHaveBeenLastCalledWith(100)
  })

  it('skips 20 and then 30 seconds as the skips come quickly, the buttons and the double taps together', async () => {
    await renderPlayer({ [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_MP4.id) })
    const props = await loadedVideo()
    await start(props)
    await moveVideoTo({ props, seconds: 100 })
    await fireEvent.press(screen.getByRole('button', { name: PLAYER_COPY.forward(SKIP_SECONDS) }))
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
    const mark = screen.getByLabelText(PLAYER_COPY.holdForward(2))
    expect(within(mark).getByText('1:40')).toBeTruthy()
    // The half held is washed, and the spot in the mark follows the video.
    expect(screen.getByTestId(HOLD_AREA_TEST_ID, HIDDEN)).toBeTruthy()
    await moveVideoTo({ props, seconds: 104 })
    expect(within(mark).getByText('1:44')).toBeTruthy()
    await fireEvent(surface(), 'touchEnd')
    expect(screen.queryByTestId(HOLD_AREA_TEST_ID, HIDDEN)).toBeNull()
    expect(videoProps()).toMatchObject({ rate: 1, paused: false })
    await fireEvent(surface(), 'longPress', LEFT)
    expect(videoProps()).toMatchObject({ rate: 1, paused: true })
    // The hold steps back on a timer, which a busy run can keep waiting.
    await waitFor(() => expect(drawnVideo.seek.mock.calls.at(-1)?.[0] ?? null).toBeLessThan(100), {
      timeout: 5000,
    })
    await fireEvent(surface(), 'touchEnd')
    expect(videoProps().paused).toBe(false)
  })

  it.each([
    { side: 'right', touch: RIGHT, playing: { rate: 2, paused: false } },
    { side: 'left', touch: LEFT, playing: { rate: 1, paused: true } },
  ])(
    'clears the controls at once as a finger is held on the $side, and holds as well with them gone',
    async ({ touch, playing }) => {
      await renderPlayer({ [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_MP4.id) })
      const props = await loadedVideo()
      await start(props)
      await moveVideoTo({ props, seconds: 100 })
      expect(screen.getByRole('button', { name: PLAYER_COPY.pause })).toBeTruthy()
      await fireEvent(surface(), 'longPress', touch)
      expect(screen.queryByRole('button', { name: PLAYER_COPY.pause })).toBeNull()
      expect(videoProps()).toMatchObject(playing)
      await fireEvent(surface(), 'touchEnd')
      // The finger lifting brings nothing back: only a tap does.
      expect(screen.getByRole('button', { name: PLAYER_COPY.showControls })).toBeTruthy()
      expect(videoProps()).toMatchObject({ rate: 1, paused: false })
      await fireEvent(surface(), 'longPress', touch)
      expect(videoProps()).toMatchObject(playing)
      expect(screen.queryByRole('button', { name: PLAYER_COPY.pause })).toBeNull()
      await fireEvent(surface(), 'touchEnd')
      expect(videoProps()).toMatchObject({ rate: 1, paused: false })
    },
  )

  it("clears the controls under a held finger even while the intro's first seconds hold them up", async () => {
    await renderPlayer({ [APP_ROUTE_PARAMS.mediaId]: String(GOOD_NEWS_MP4.id) })
    const props = await loadedVideo()
    await start(props)
    await moveVideoTo({ props, seconds: GOOD_NEWS_INTRO.start + 2 })
    expect(await screen.findByRole('button', { name: PLAYER_COPY.skipIntro })).toBeTruthy()
    await fireEvent(surface(), 'longPress', RIGHT)
    expect(screen.queryByRole('button', { name: PLAYER_COPY.skipIntro })).toBeNull()
    await fireEvent(surface(), 'touchEnd')
    expect(screen.getByRole('button', { name: PLAYER_COPY.skipIntro })).toBeTruthy()
  })

  it("lets a finger between the bar's buttons through to the picture, so a hold works there too", async () => {
    await renderPlayer({ [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_MP4.id) })
    await start(await loadedVideo())
    // The host views from a control up to the controls' own full screen layer.
    const viewsAbove = (
      node: ReturnType<typeof screen.getByRole> | null,
    ): ReturnType<typeof screen.getByRole>[] => {
      if (node === null) return []
      const position = StyleSheet.flatten(node.props.style)?.position ?? null
      if (position === 'absolute') return []
      return [node, ...viewsAbove(node.parent)]
    }
    const controls = [
      screen.getByRole('button', { name: PLAYER_COPY.forward(10) }),
      screen.getByRole('button', { name: PLAYER_COPY.mute }),
      screen.getByRole('adjustable', { name: PLAYER_COPY.seek }),
    ]
    const taking = controls
      .flatMap((control) => viewsAbove(control.parent))
      .filter((view) => view.props.pointerEvents !== 'box-none')
    expect(taking).toHaveLength(0)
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
    expect(drawnVideo.props?.muted ?? false).toBe(true)
    await fireEvent(screen.getByRole('button', { name: PLAYER_COPY.unmute }), 'longPress')
    expect(screen.queryByRole('adjustable', { name: PLAYER_COPY.volume })).toBeNull()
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

  it("marks the middle of the picture with the bar button's icon, pause while it plays and play while paused, inside the controls that fade, held sideways", async () => {
    mockWindow.mockImplementation(() => LANDSCAPE_WINDOW)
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
      if ((StyleSheet.flatten(node.props.style)?.opacity ?? null) !== null) return node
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

  it('keeps the picture clear between two shades held upright, with Play solid and in the middle of its row', async () => {
    await renderPlayer({ [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_VERTICAL.id) })
    await start(await loadedVideo())
    expect(screen.getByTestId(PLAYER_SHADE_TEST_ID)).toBeTruthy()
    expect(screen.queryByTestId(PLAY_STATE_TEST_IDS.playing, HIDDEN)).toBeNull()
    const pause = screen.getByRole('button', { name: PLAYER_COPY.pause })
    const { overPicture } = appThemeOf(DEFAULT_THEME)
    expect(styleOf(pause)?.backgroundColor ?? null).toBe(overPicture.text)
    // The row keeps its room for a next video while there is none.
    expect(screen.queryByRole('button', { name: new RegExp(`^${PLAYER_COPY.next}`) })).toBeNull()
    const row = pause.parent?.children ?? []
    expect(row).toHaveLength(5)
    expect(row.indexOf(pause)).toBe(2)
  })

  it('raises a vertical video to the top of an upright window, and fills a window on its side', async () => {
    const frameOf = () => styleOf(screen.getByTestId(PICTURE_FRAME_TEST_ID, HIDDEN))
    const upright = await renderPlayer({ [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_VERTICAL.id) })
    await loadedVideo()
    expect(frameOf()?.height ?? null).toBeCloseTo((PORTRAIT_WINDOW.width * 16) / 9)
    await upright.unmount()
    mockWindow.mockImplementation(() => LANDSCAPE_WINDOW)
    await renderPlayer({ [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_VERTICAL.id) })
    await loadedVideo()
    expect(frameOf()?.height ?? null).toBeNull()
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

  it('clears the controls after the linger while the video is paused, and a tap brings them back without playing', async () => {
    await renderPlayer({ [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_MP4.id) })
    await start(await loadedVideo())
    await fireEvent.press(screen.getByRole('button', { name: PLAYER_COPY.pause }))
    expect(videoProps().paused).toBe(true)
    await act(async () => usePlayerPrefs.setState({ controlsLingerSeconds: 0 }))
    const hidden = await screen.findByRole('button', { name: PLAYER_COPY.showControls })
    expect(screen.queryByRole('button', { name: PLAYER_COPY.play })).toBeNull()
    await act(async () =>
      usePlayerPrefs.setState({ controlsLingerSeconds: CONTROLS_LINGER_SECONDS.max }),
    )
    await fireEvent.press(hidden)
    expect(await screen.findByRole('button', { name: PLAYER_COPY.play })).toBeTruthy()
    await act(async () => sleep(DOUBLE_TAP_MS * 2))
    expect(videoProps().paused).toBe(true)
  })

  it("clears the controls after the linger while the video is paused in the intro's first seconds", async () => {
    await renderPlayer({ [APP_ROUTE_PARAMS.mediaId]: String(GOOD_NEWS_MP4.id) })
    const props = await loadedVideo()
    await start(props)
    await moveVideoTo({ props, seconds: GOOD_NEWS_INTRO.start + 2 })
    await fireEvent.press(await screen.findByRole('button', { name: PLAYER_COPY.pause }))
    await act(async () => usePlayerPrefs.setState({ controlsLingerSeconds: 0 }))
    await waitFor(() => expect(screen.queryByRole('button', { name: PLAYER_COPY.play })).toBeNull())
  })

  it('clears the controls after the linger once the video has ended', async () => {
    await renderPlayer({ [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_MP4.id) })
    const props = await loadedVideo()
    await start(props)
    await act(async () => props.onEnd?.())
    expect(screen.getByRole('button', { name: PLAYER_COPY.play })).toBeTruthy()
    await act(async () => usePlayerPrefs.setState({ controlsLingerSeconds: 0 }))
    expect(await screen.findByRole('button', { name: PLAYER_COPY.showControls })).toBeTruthy()
  })

  it('keeps the controls up while a finger rests on one, as along the line, and lets them go once it lifts', async () => {
    await renderPlayer({ [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_MP4.id) })
    await start(await loadedVideo())
    const line = screen.getByRole('adjustable', { name: PLAYER_COPY.seek })
    await fireEvent(line, 'touchStart')
    await act(async () => usePlayerPrefs.setState({ controlsLingerSeconds: 0 }))
    await act(async () => sleep(DOUBLE_TAP_MS))
    expect(screen.getByRole('button', { name: PLAYER_COPY.pause })).toBeTruthy()
    await fireEvent(line, 'touchEnd')
    expect(await screen.findByRole('button', { name: PLAYER_COPY.showControls })).toBeTruthy()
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

    const chip = screen.getByRole('button', { name: `${PLAYER_COPY.subtitles}: English` })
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

  it('sets the time of day, the time played and the length in Young Serif', async () => {
    await renderPlayer({ [APP_ROUTE_PARAMS.mediaId]: String(BUSBOYS_MP4.id) })
    await start(await loadedVideo())
    const times = screen.getAllByText(TIMES)
    expect(times).toHaveLength(3)
    expect(times.map((time) => styleOf(time)?.fontFamily ?? null)).toEqual(
      times.map(() => DISPLAY_FONT),
    )
  })

  it('stacks the tools under the transport on a phone too narrow for one row', async () => {
    const barOf = () => screen.getByTestId(TRANSPORT_BAR_TEST_ID)
    mockWindow.mockImplementation(() => LANDSCAPE_WINDOW)
    const wide = await renderPlayer({ [APP_ROUTE_PARAMS.mediaId]: String(GOOD_NEWS_MP4.id) })
    await loadedVideo()
    expect(styleOf(barOf())?.flexDirection ?? null).toBe('row')
    await wide.unmount()
    mockWindow.mockImplementation(() => NARROW_WINDOW)
    await renderPlayer({ [APP_ROUTE_PARAMS.mediaId]: String(GOOD_NEWS_MP4.id) })
    await loadedVideo()
    await screen.findByRole('button', { name: new RegExp(`^${PLAYER_COPY.next}`) })
    expect(styleOf(barOf())?.flexDirection ?? null).not.toBe('row')
  })

  describe('Repeat', () => {
    const repeatButton = (name: string) =>
      screen.getByRole('button', { name: PLAYER_COPY.repeat(name) })

    // Good News About Hell, which has an episode after it, playing with autoplay on.
    const playingWithNext = async () => {
      usePlayerPrefs.setState({ autoplay: true })
      await renderPlayer({ [APP_ROUTE_PARAMS.mediaId]: String(GOOD_NEWS_MP4.id) })
      const props = await loadedVideo()
      await start(props)
      await screen.findByRole('button', { name: new RegExp(`^${PLAYER_COPY.next}`) })
      return props
    }

    // The video running out, then the player saying it plays, as it does once started again.
    const end = async () => act(async () => videoProps().onEnd?.())
    const playOn = async () =>
      act(async () => videoProps().onPlaybackStateChanged?.({ isPlaying: true, isSeeking: false }))

    it('plays the video once more, turns itself off, then carries on to the next', async () => {
      await playingWithNext()
      await fireEvent.press(repeatButton('Off'))
      expect(screen.getByText(PLAY_REPEAT_COPY.set.once)).toBeTruthy()
      await end()
      expect(mockReplace).not.toHaveBeenCalled()
      expect(drawnVideo.seek).toHaveBeenLastCalledWith(0)
      expect(videoProps().paused).toBe(false)
      expect(screen.getByText(PLAY_REPEAT_COPY.playingAgain)).toBeTruthy()
      expect(repeatButton('Off')).toBeTruthy()
      await playOn()
      await end()
      expect(mockReplace).toHaveBeenCalledTimes(1)
    })

    it('plays the video again every time while it is always, until it is turned off', async () => {
      await playingWithNext()
      await fireEvent.press(repeatButton('Off'))
      await fireEvent.press(repeatButton('Once'))
      drawnVideo.seek.mockClear()
      await end()
      await playOn()
      await end()
      await playOn()
      expect(drawnVideo.seek.mock.calls.filter(([to]) => to === 0)).toHaveLength(2)
      expect(videoProps().paused).toBe(false)
      expect(mockReplace).not.toHaveBeenCalled()
      await fireEvent.press(repeatButton('Always'))
      expect(repeatButton('Off')).toBeTruthy()
      await end()
      expect(mockReplace).toHaveBeenCalledTimes(1)
    })

    it('counts the last seconds down round its own button, and Next still goes on', async () => {
      const props = await playingWithNext()
      const length = BUSBOYS_MP4.duration ?? 0
      await moveVideoTo({ props, seconds: length - 5 })
      expect(screen.queryByTestId(REPEAT_RING_TEST_ID)).toBeNull()
      await fireEvent.press(repeatButton('Off'))
      expect(screen.getByTestId(REPEAT_RING_TEST_ID)).toBeTruthy()
      await fireEvent.press(
        screen.getByRole('button', { name: new RegExp(`^${PLAYER_COPY.next}`) }),
      )
      expect(mockReplace).toHaveBeenCalledTimes(1)
    })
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
