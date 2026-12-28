import { ENGINE_KINDS } from '@raven/ui/headless'
import { PLAYER_SOURCE_KINDS } from '@raven/core'
import { afterEach, beforeEach, describe, expect, it, jest, spyOn } from 'bun:test'
import {
  CAPTION_SIZES,
  DEFAULT_CAPTION_STYLE,
  ITEM_TYPES,
  MARKER_KINDS,
  MARKER_SOURCES,
  type Marker,
  type MediaItem,
  type MediaTracks,
  type PlaybackSettingsState,
  type SubtitleTrack,
} from '@raven/core'
import { act, fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes, useNavigationType } from 'react-router-dom'
import { Player } from '@/player/Player'
import type { PlayerTitle } from '@raven/ui/headless'
import { api } from '@/test/playerApi'
import { setBrowserSupport, setStreamSupport } from '@/test/canPlay'
import { itemSummary, mediaItem, mediaPlane } from '@/test/fixtures'
import { DEFAULT_PLAYBACK_STATE } from '@/test/render'
import { renderPlayer } from '@/test/playerRender'
import {
  CONTROLS_LINGER_SECONDS,
  usePlayerPrefs,
  useHostPlayer,
  NO_TITLE_EXTRAS,
  NO_HOST_EXTRAS,
} from '@raven/ui/headless'

type TestPlayerProps = {
  media: MediaItem
  backTo: string
  next?: PlayerTitle['next']
  markers?: PlayerTitle['markers']
  logo?: PlayerTitle['logo']
  homeTo?: PlayerTitle['homeTo']
}

// A host as the web's is: new services on every render, the player only once they are in the store.
const TestPlayer = ({
  media,
  backTo,
  next = null,
  markers = null,
  logo = null,
  homeTo = null,
}: TestPlayerProps) => {
  const isHosting = useHostPlayer({
    title: {
      ...NO_TITLE_EXTRAS,
      label: media.title,
      logo,
      homeTo,
      duration: media.duration,
      resumeAt: 0,
      backTo,
      next,
      markers,
    },
    posterUrl: null,
    ...NO_HOST_EXTRAS,
    escape: null,
    progress: { started: () => {}, save: () => {}, left: () => {}, duration: null },
  })
  return (
    isHosting && (
      <Player
        engine={{
          kind: ENGINE_KINDS.html,
          source: { kind: PLAYER_SOURCE_KINDS.server, media, api, mediaPlane: mediaPlane() },
        }}
      />
    )
  )
}

const subtitleTrack = (overrides: Partial<SubtitleTrack>): SubtitleTrack => ({
  id: 'embedded-0',
  source: 'embedded',
  codec: 'subrip',
  language: 'en',
  title: null,
  default: false,
  forced: false,
  hearingImpaired: false,
  supported: true,
  ...overrides,
})

const TRACKS: MediaTracks = {
  audio: [
    { index: 0, codec: 'aac', channels: 6, language: 'en', title: null, default: true },
    { index: 1, codec: 'aac', channels: 2, language: 'ja', title: 'Commentary', default: false },
  ],
  subtitles: [
    subtitleTrack({ id: 'embedded-0' }),
    subtitleTrack({
      id: 'embedded-1',
      codec: 'hdmv_pgs_subtitle',
      language: 'ja',
      supported: false,
    }),
  ],
  defaultAudio: 0,
  frameRate: 24,
}

const spies: Array<{ mockRestore: () => void }> = []
const stubTracks = (tracks: MediaTracks = TRACKS) =>
  spies.push(spyOn(api, 'getTracks').mockImplementation(async () => tracks))

afterEach(() => {
  spies.splice(0).forEach((spy) => spy.mockRestore())
})

const press = (key: string) => fireEvent.keyDown(window, { key })

type TimeToProps = { video: HTMLVideoElement; time: number }

// Moves the video to `time`, as playback reaching it would.
const timeTo = ({ video, time }: TimeToProps) => {
  video.currentTime = time
  fireEvent(video, new Event('timeupdate'))
}

describe('Player', () => {
  // Safari's answer to Matroska: no.
  beforeEach(() => {
    setBrowserSupport((mime) => !mime.startsWith('video/x-matroska'))
    stubTracks()
  })

  it('goes straight to the video when the browser can play the file', () => {
    const { container } = renderPlayer({
      ui: <TestPlayer media={mediaItem({ container: 'mp4' })} backTo="/libraries/2" />,
    })
    const video = container.querySelector('video')
    expect(video).toHaveAttribute('src', '/api/media/7/file')
    expect(video).toHaveAttribute('autoplay')
    expect(document.activeElement).toBe(video)
  })

  it('plays a Dolby Vision profile 5 file on, and says why its colours are off until dismissed', async () => {
    const getStreams = spyOn(api, 'getStreams').mockImplementation(async () => ({
      video: {
        codec: 'hevc',
        profile: 'Main 10',
        bitrate: null,
        range: 'dolbyVision',
        isDolbyVisionOnly: true,
        dolbyVision: null,
      },
      audio: [],
    }))
    spies.push(getStreams)
    const { container } = renderPlayer({
      ui: (
        <TestPlayer
          media={mediaItem({ container: 'mp4', hdr: true, versions: 2 })}
          backTo="/libraries/2"
        />
      ),
    })
    const notice = await screen.findByRole('complementary', { name: 'Why the colours look off' })
    expect(within(notice).getByText(/Apple TV 4K/)).toBeInTheDocument()
    expect(
      within(notice).getByText('Or go back and pick another version of it.'),
    ).toBeInTheDocument()
    expect(container.querySelector('video')).toHaveAttribute('src', '/api/media/7/file')
    await userEvent.click(within(notice).getByRole('button', { name: 'Keep watching' }))
    expect(screen.queryByRole('complementary', { name: 'Why the colours look off' })).toBeNull()
    expect(container.querySelector('video')).toHaveAttribute('src', '/api/media/7/file')
  })

  it('explains why a file cannot play instead of loading it', () => {
    const { container } = renderPlayer({
      ui: <TestPlayer media={mediaItem()} backTo="/libraries/2" />,
    })
    expect(container.querySelector('video')).toBeNull()
    expect(screen.getByText("This video can't play in this browser.")).toBeInTheDocument()
    expect(screen.getByText("The MKV container isn't supported here.")).toBeInTheDocument()
  })

  it('waits for the server’s playback settings before it picks a source', async () => {
    setStreamSupport(() => true)
    const off: PlaybackSettingsState = {
      ...DEFAULT_PLAYBACK_STATE,
      settings: { ...DEFAULT_PLAYBACK_STATE.settings, transcoding: 'off' },
    }
    spies.push(spyOn(api, 'getPlaybackSettings').mockImplementation(async () => off))
    const { container } = renderPlayer({
      ui: <TestPlayer media={mediaItem()} backTo="/libraries/2" />,
      playback: null,
    })
    expect(screen.getByLabelText('Loading')).toBeInTheDocument()
    expect(container.querySelector('video')).toBeNull()
    // Nothing is converted, so the Matroska file has no way to play here.
    expect(await screen.findByText("This video can't play in this browser.")).toBeInTheDocument()
  })

  it('sends the original file under Always, and marks its own audio track as the one playing', async () => {
    const forced: PlaybackSettingsState = {
      ...DEFAULT_PLAYBACK_STATE,
      settings: { ...DEFAULT_PLAYBACK_STATE.settings, directPlay: 'force' },
    }
    const { container } = renderPlayer({
      ui: <TestPlayer media={mediaItem()} backTo="/libraries/2" />,
      playback: forced,
    })
    expect(container.querySelector('video')).toHaveAttribute('src', '/api/media/7/file')
    await userEvent.click(screen.getByRole('button', { name: /^Audio/ }))
    const menu = await screen.findByRole('dialog', { name: 'Audio' })
    await userEvent.click(
      await within(within(menu).getByRole('group', { name: 'Audio' })).findByRole('radio', {
        name: /Japanese/,
      }),
    )
    // Without a stream to remux into, the file plays on, with its default track.
    expect(container.querySelector('video')).toHaveAttribute('src', '/api/media/7/file')
    const audio = within(
      within(await screen.findByRole('dialog', { name: 'Audio' })).getByRole('group', {
        name: 'Audio',
      }),
    )
    expect(audio.getByRole('radio', { name: /English/ })).toBeChecked()
    expect(audio.getByRole('radio', { name: /Japanese/ })).not.toBeChecked()
  })

  it('lets the viewer try anyway', async () => {
    const { container } = renderPlayer({
      ui: <TestPlayer media={mediaItem()} backTo="/libraries/2" />,
    })
    await userEvent.click(screen.getByRole('button', { name: 'Try playing anyway' }))
    expect(container.querySelector('video')).toHaveAttribute('src', '/api/media/7/file')
  })
})

describe('the player controls', () => {
  beforeEach(() => {
    stubTracks()
    spies.push(spyOn(api, 'getSubtitles').mockImplementation(async () => []))
  })

  it("draws its own controls rather than the browser's", () => {
    const { container } = renderPlayer({
      ui: <TestPlayer media={mediaItem({ container: 'mp4' })} backTo="/libraries/2" />,
    })
    expect(container.querySelector('video')).not.toHaveAttribute('controls')
    expect(screen.getByRole('button', { name: 'Play (k)' })).toBeInTheDocument()
    expect(screen.getByRole('slider', { name: 'Seek' })).toHaveAttribute(
      'aria-valuetext',
      '0:00 of 1:36:52',
    )
    expect(screen.getByRole('slider', { name: 'Volume' })).toBeInTheDocument()
  })

  it('lists audio, subtitles and speed in the menus their pills open', async () => {
    renderPlayer({
      ui: <TestPlayer media={mediaItem({ container: 'mp4' })} backTo="/libraries/2" />,
    })
    await userEvent.click(screen.getByRole('button', { name: /^Audio/ }))
    const audioMenu = await screen.findByRole('dialog', { name: 'Audio' })
    const audio = within(within(audioMenu).getByRole('group', { name: 'Audio' }))
    expect(await audio.findByRole('radio', { name: /English/ })).toBeChecked()
    expect(audio.getByRole('radio', { name: /Japanese/ })).not.toBeChecked()
    await userEvent.click(screen.getByRole('button', { name: /^Subtitles/ }))
    const subtitleMenu = await screen.findByRole('dialog', { name: 'Subtitles' })
    expect(screen.queryByRole('dialog', { name: 'Audio' })).toBeNull()
    const subtitles = within(within(subtitleMenu).getByRole('group', { name: 'Subtitles' }))
    expect(subtitles.getByRole('radio', { name: 'Off' })).toBeChecked()
    expect(subtitles.getByRole('radio', { name: /Japanese/ })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: /^Playback:/ }))
    const playback = await screen.findByRole('dialog', { name: 'Playback' })
    expect(within(playback).getByRole('radio', { name: 'Normal' })).toBeChecked()
    expect(within(playback).getByText('Playing the original file')).toBeInTheDocument()
  })

  it('opens Playback info from the Playback menu and keeps it over the video until closed', async () => {
    spies.push(
      spyOn(api, 'getStreams').mockImplementation(async () => ({ video: null, audio: [] })),
    )
    const { container } = renderPlayer({
      ui: <TestPlayer media={mediaItem({ container: 'mp4' })} backTo="/libraries/2" />,
    })
    await userEvent.click(screen.getByRole('button', { name: /^Playback:/ }))
    const menu = await screen.findByRole('dialog', { name: 'Playback' })
    await userEvent.click(within(menu).getByRole('button', { name: 'Playback info' }))
    expect(screen.queryByRole('dialog', { name: 'Playback' })).toBeNull()
    const info = screen.getByRole('dialog', { name: 'Playback info' })
    expect(within(info).getByText('HTML video')).toBeInTheDocument()
    expect(within(info).getByText('Direct play')).toBeInTheDocument()
    expect(within(info).getByText('MP4')).toBeInTheDocument()
    // The menu opens again beside it.
    await userEvent.click(screen.getByRole('button', { name: /^Playback:/ }))
    expect(await screen.findByRole('dialog', { name: 'Playback' })).toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'Playback info' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Close playback info' }))
    expect(screen.queryByRole('dialog', { name: 'Playback info' })).toBeNull()
    expect(document.activeElement).toBe(container.querySelector('video'))
  })

  it('remembers a subtitle choice for the next video', async () => {
    renderPlayer({
      ui: <TestPlayer media={mediaItem({ container: 'mp4' })} backTo="/libraries/2" />,
    })
    await userEvent.click(screen.getByRole('button', { name: 'Subtitles: Off' }))
    const menu = await screen.findByRole('dialog', { name: 'Subtitles' })
    const subtitles = within(within(menu).getByRole('group', { name: 'Subtitles' }))
    await userEvent.click(await subtitles.findByRole('radio', { name: /^English/ }))
    expect(usePlayerPrefs.getState().subtitles).toEqual({ on: true, language: 'en' })
    expect(screen.getByRole('button', { name: 'Subtitles: English' })).toHaveAttribute(
      'aria-expanded',
      'true',
    )
  })

  it('shows the cues of the chosen track over the picture', async () => {
    usePlayerPrefs.setState({ subtitles: { on: true, language: 'en' } })
    spies.push(
      spyOn(api, 'getSubtitles').mockImplementation(async () => [
        { start: 0, end: 30, text: 'Hello <i>there</i>' },
      ]),
    )
    renderPlayer({
      ui: <TestPlayer media={mediaItem({ container: 'mp4' })} backTo="/libraries/2" />,
    })
    expect(await screen.findByText('there')).toHaveClass('italic')
    expect(screen.getByText('Hello')).toBeInTheDocument()
  })

  it("answers YouTube's keys", async () => {
    // Its keys turn subtitles on; the cues they would read are no part of this test.
    spies.push(spyOn(api, 'getSubtitles').mockImplementation(() => new Promise(() => undefined)))
    const { container } = renderPlayer({
      ui: <TestPlayer media={mediaItem({ container: 'mp4' })} backTo="/libraries/2" />,
    })
    const video = container.querySelector('video')
    if (!video) throw new Error('no video')
    await screen.findByRole('button', { name: 'Subtitles: Off' })
    await act(async () => {
      await api.getTracks(7)
    })

    press('5')
    expect(video.currentTime).toBeCloseTo(5812.768 / 2, 0)
    press('j')
    expect(video.currentTime).toBeCloseTo(5812.768 / 2 - 10, 0)
    press('Home')
    expect(video.currentTime).toBe(0)

    press('c')
    expect(usePlayerPrefs.getState().subtitles.on).toBe(true)
    press('+')
    expect(screen.getAllByText('Subtitle size: Large').length).toBeGreaterThan(0)
    expect(usePlayerPrefs.getState().captionStyle).toEqual({
      ...DEFAULT_CAPTION_STYLE,
      size: CAPTION_SIZES.large,
    })
    press('>')
    expect(video.playbackRate).toBe(1.25)

    press('?')
    expect(screen.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeInTheDocument()
    // With the list open, other keys wait.
    press('l')
    expect(video.currentTime).toBe(0)
    press('Escape')
    expect(screen.queryByRole('dialog', { name: 'Keyboard shortcuts' })).toBeNull()
  })

  it('plays or pauses on Space with a bar button focused, never pressing it, while Enter still does', () => {
    const fullscreen = spyOn(document.documentElement, 'requestFullscreen').mockImplementation(
      async () => undefined,
    )
    const play = spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(async () => undefined)
    renderPlayer({
      ui: <TestPlayer media={mediaItem({ container: 'mp4' })} backTo="/libraries/2" />,
    })
    const button = screen.getByRole('button', { name: 'Full screen (f)' })
    act(() => button.focus())
    const down = fireEvent.keyDown(button, { key: ' ' })
    const up = fireEvent.keyUp(button, { key: ' ' })
    expect([down, up]).toEqual([false, false])
    expect(play).toHaveBeenCalledTimes(1)
    expect(fireEvent.keyDown(button, { key: 'Enter' })).toBe(true)
    expect(fullscreen).not.toHaveBeenCalled()
    fullscreen.mockRestore()
    play.mockRestore()
  })

  it('leaves keys alone while the volume slider has them', () => {
    const { container } = renderPlayer({
      ui: <TestPlayer media={mediaItem({ container: 'mp4' })} backTo="/libraries/2" />,
    })
    const video = container.querySelector('video')
    fireEvent.keyDown(screen.getByRole('slider', { name: 'Volume' }), { key: 'l' })
    expect(video?.currentTime ?? null).toBe(0)
  })

  it('plays the next video in line once this one ends, and offers it sooner', async () => {
    const upNext = [
      mediaItem({ id: 8, title: 'Busboys 2 (2027)', container: 'mp4' }),
      mediaItem({ id: 9, title: 'Busboys 3 (2028)', container: 'mp4' }),
    ]
    const { container } = renderPlayer({
      ui: (
        <Routes>
          <Route
            path="/"
            element={
              <TestPlayer
                media={mediaItem({ container: 'mp4' })}
                next={{ to: '/watch/8', state: { remaining: 9 }, label: upNext[0]?.title ?? '' }}
                backTo="/libraries/2"
              />
            }
          />
          <Route path="watch/:id" element={<p>Playing the next video</p>} />
        </Routes>
      ),
    })
    expect(screen.getByRole('link', { name: /^Up next: Busboys 2/ })).toHaveAttribute(
      'href',
      '/watch/8',
    )
    const video = container.querySelector('video')
    if (!video) throw new Error('no video')
    fireEvent(video, new Event('ended'))
    expect(await screen.findByText('Playing the next video')).toBeInTheDocument()
  })

  describe('Repeat', () => {
    const withNext = (
      <Routes>
        <Route
          path="/"
          element={
            <TestPlayer
              media={mediaItem({ container: 'mp4' })}
              next={{ to: '/watch/8', state: null, label: 'Busboys 2 (2027)' }}
              backTo="/libraries/2"
            />
          }
        />
        <Route path="watch/:id" element={<p>Playing the next video</p>} />
      </Routes>
    )
    const setup = () => {
      usePlayerPrefs.setState({ autoplay: true })
      const play = spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(
        async () => undefined,
      )
      spies.push(play)
      const { container } = renderPlayer({ ui: withNext })
      const video = container.querySelector('video')
      if (!video) throw new Error('no video')
      play.mockClear()
      const end = () => {
        timeTo({ video, time: 5812.768 })
        fireEvent(video, new Event('ended'))
      }
      return { container, video, play, end }
    }
    const pill = (name: string) => screen.getByRole('button', { name: `Repeat: ${name} (r)` })

    it('plays the video once more, turns itself off, then carries on to the next', async () => {
      const { video, play, end } = setup()
      await userEvent.click(pill('Off'))
      end()
      expect(screen.queryByText('Playing the next video')).toBeNull()
      expect(video.currentTime).toBe(0)
      expect(play).toHaveBeenCalledTimes(1)
      expect(screen.getAllByText('Playing again')).not.toHaveLength(0)
      expect(pill('Off')).toBeInTheDocument()
      fireEvent(video, new Event('play'))
      end()
      expect(await screen.findByText('Playing the next video')).toBeInTheDocument()
    })

    it('plays the video again every time while it is always', async () => {
      const { video, play, end } = setup()
      fireEvent.keyDown(window, { key: 'r' })
      expect(screen.getAllByText('Repeat once')).not.toHaveLength(0)
      fireEvent.keyDown(window, { key: 'r' })
      expect(screen.getAllByText('Repeat always')).not.toHaveLength(0)
      end()
      fireEvent(video, new Event('play'))
      end()
      expect(play).toHaveBeenCalledTimes(2)
      expect(video.currentTime).toBe(0)
      expect(pill('Always')).toBeInTheDocument()
      expect(screen.queryByText('Playing the next video')).toBeNull()
    })

    it('offers nothing after it and counts down on its own pill, but Next still goes on', async () => {
      const { container, video } = setup()
      await userEvent.click(pill('Off'))
      timeTo({ video, time: 5812.768 - 5 })
      expect(screen.queryByRole('region', { name: 'Busboys 2 (2027)' })).toBeNull()
      expect(container.querySelectorAll('[data-countdown]')).toHaveLength(1)
      expect(pill('Once').querySelector('[data-countdown]')).not.toBeNull()
      await userEvent.click(screen.getByRole('button', { name: 'Next: Busboys 2 (2027)' }))
      expect(await screen.findByText('Playing the next video')).toBeInTheDocument()
    })
  })

  it('waits at the end with autoplay off, which the Playback menu switches', async () => {
    usePlayerPrefs.setState({ autoplay: false })
    const { container } = renderPlayer({
      ui: (
        <Routes>
          <Route
            path="/"
            element={
              <TestPlayer
                media={mediaItem({ container: 'mp4' })}
                next={{ to: '/watch/8', state: null, label: 'Busboys 2 (2027)' }}
                backTo="/libraries/2"
              />
            }
          />
          <Route path="watch/:id" element={<p>Playing the next video</p>} />
        </Routes>
      ),
    })
    const video = container.querySelector('video')
    if (!video) throw new Error('no video')
    fireEvent(video, new Event('ended'))
    expect(screen.queryByText('Playing the next video')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: /^Playback/ }))
    await userEvent.click(
      within(screen.getByRole('group', { name: 'Autoplay' })).getByRole('radio', { name: 'On' }),
    )
    expect(usePlayerPrefs.getState().autoplay).toBe(true)
  })

  it('plays what is up next at once from Next', async () => {
    renderPlayer({
      ui: (
        <Routes>
          <Route
            path="/"
            element={
              <TestPlayer
                media={mediaItem({ container: 'mp4' })}
                next={{ to: '/watch/8', state: null, label: 'Busboys 2 (2027)' }}
                backTo="/libraries/2"
              />
            }
          />
          <Route path="watch/:id" element={<p>Playing the next video</p>} />
        </Routes>
      ),
    })
    await userEvent.click(screen.getByRole('button', { name: 'Next: Busboys 2 (2027)' }))
    expect(await screen.findByText('Playing the next video')).toBeInTheDocument()
  })

  it('counts down to what is up next only in the last seconds, for as long as the viewer set', () => {
    usePlayerPrefs.setState({ autoplay: true, autoplayCountdownSeconds: 20 })
    const { container } = renderPlayer({
      ui: (
        <TestPlayer
          media={mediaItem({ container: 'mp4' })}
          next={{ to: '/watch/8', state: null, label: 'Busboys 2 (2027)' }}
          backTo="/libraries/2"
        />
      ),
    })
    const video = container.querySelector('video')
    if (!video) throw new Error('no video')
    timeTo({ video, time: 600 })
    expect(container.querySelector('[data-countdown]')).toBeNull()
    expect(screen.queryByRole('region', { name: 'Busboys 2 (2027)' })).toBeNull()
    timeTo({ video, time: 5812.768 - 10 })
    expect(container.querySelector('[data-countdown]')).toHaveAttribute('data-countdown', '0.5')
    const card = screen.getByRole('region', { name: 'Busboys 2 (2027)' })
    expect(within(card).getByText('Plays in 10 seconds')).toBeInTheDocument()
  })

  it('offers what is up next on a card, which Play now plays and Watch credits puts away', async () => {
    usePlayerPrefs.setState({ autoplay: true })
    const { container } = renderPlayer({
      ui: (
        <Routes>
          <Route
            path="/"
            element={
              <TestPlayer
                media={mediaItem({ container: 'mp4' })}
                next={{
                  to: '/watch/8',
                  state: null,
                  label: 'Busboys · S01E02 · Pilot, Part 2',
                  detail: 'Season 1, Episode 2',
                  posterUrl: '/thumbs/8.jpg',
                }}
                backTo="/libraries/2"
              />
            }
          />
          <Route path="watch/:id" element={<p>Playing the next video</p>} />
        </Routes>
      ),
    })
    const video = container.querySelector('video')
    if (!video) throw new Error('no video')
    timeTo({ video, time: 5812.768 - 5 })
    const card = screen.getByRole('region', { name: 'Busboys · S01E02 · Pilot, Part 2' })
    expect(within(card).getByText('Up next')).toBeInTheDocument()
    expect(within(card).getByText('Season 1, Episode 2')).toBeInTheDocument()
    expect(card.querySelector('img')).toHaveAttribute('src', '/thumbs/8.jpg')

    await userEvent.click(within(card).getByRole('button', { name: 'Watch credits' }))
    expect(screen.queryByRole('region', { name: /^Busboys/ })).toBeNull()
    // The card stays away for this title; the end still plays what is next.
    timeTo({ video, time: 5812.768 - 2 })
    expect(screen.queryByRole('region', { name: /^Busboys/ })).toBeNull()
    fireEvent(video, new Event('ended'))
    expect(await screen.findByText('Playing the next video')).toBeInTheDocument()
  })

  it('plays what is up next from the card at once', async () => {
    const { container } = renderPlayer({
      ui: (
        <Routes>
          <Route
            path="/"
            element={
              <TestPlayer
                media={mediaItem({ container: 'mp4' })}
                next={{ to: '/watch/8', state: null, label: 'Busboys 2 (2027)' }}
                backTo="/libraries/2"
              />
            }
          />
          <Route path="watch/:id" element={<p>Playing the next video</p>} />
        </Routes>
      ),
    })
    const video = container.querySelector('video')
    if (!video) throw new Error('no video')
    timeTo({ video, time: 5812.768 - 5 })
    await userEvent.click(screen.getByRole('button', { name: 'Play now' }))
    expect(await screen.findByText('Playing the next video')).toBeInTheDocument()
  })

  it('shows the card without a countdown while autoplay is off', () => {
    usePlayerPrefs.setState({ autoplay: false })
    const { container } = renderPlayer({
      ui: (
        <TestPlayer
          media={mediaItem({ container: 'mp4' })}
          next={{ to: '/watch/8', state: null, label: 'Busboys 2 (2027)' }}
          backTo="/libraries/2"
        />
      ),
    })
    const video = container.querySelector('video')
    if (!video) throw new Error('no video')
    timeTo({ video, time: 5812.768 - 5 })
    expect(screen.getByRole('region', { name: 'Busboys 2 (2027)' })).toBeInTheDocument()
    expect(screen.queryByText(/^Plays in/)).toBeNull()
    expect(container.querySelector('[data-countdown]')).toBeNull()
  })

  it('offers the next season after a season played on its own, but never plays it by itself', async () => {
    usePlayerPrefs.setState({ autoplay: true })
    const { container } = renderPlayer({
      ui: (
        <Routes>
          <Route
            path="/"
            element={
              <TestPlayer
                media={mediaItem({ container: 'mp4' })}
                next={{
                  to: '/watch/20',
                  state: null,
                  label: 'Busboys · S02E01 · Return',
                  detail: 'Season 2, Episode 1',
                  isNextSeason: true,
                }}
                backTo="/libraries/2"
              />
            }
          />
          <Route path="watch/:id" element={<p>Playing the next video</p>} />
        </Routes>
      ),
    })
    const video = container.querySelector('video')
    if (!video) throw new Error('no video')
    timeTo({ video, time: 5812.768 - 5 })
    const card = screen.getByRole('region', { name: 'Busboys · S02E01 · Return' })
    expect(within(card).getByText('Next season')).toBeInTheDocument()
    expect(container.querySelector('[data-countdown]')).toBeNull()
    fireEvent(video, new Event('ended'))
    expect(screen.queryByText('Playing the next video')).toBeNull()
    await userEvent.click(within(card).getByRole('button', { name: 'Play next season' }))
    expect(await screen.findByText('Playing the next video')).toBeInTheDocument()
  })

  it("breaks the timeline at the file's chapters", () => {
    const { container } = renderPlayer({
      ui: (
        <TestPlayer
          media={mediaItem({ container: 'mp4' })}
          backTo="/libraries/2"
          markers={{
            intro: null,
            credits: null,
            chapters: [
              { start: 0, end: 2906.384, title: 'Opening' },
              { start: 2906.384, end: 5812.768, title: 'Part B' },
            ],
          }}
        />
      ),
    })
    expect(container.querySelector('.rail')?.getAttribute('style') ?? '').toContain('50%')
  })

  describe('with the markers of a file', () => {
    const LENGTH = 5812.768
    const INTRO: Marker = {
      kind: MARKER_KINDS.intro,
      start: 40,
      end: 100,
      source: MARKER_SOURCES.chapter,
      confidence: 1,
    }
    const CREDITS: Marker = {
      kind: MARKER_KINDS.credits,
      start: 5500,
      end: 5700,
      source: MARKER_SOURCES.chapter,
      confidence: 1,
    }
    const MARKERS = { intro: INTRO, credits: CREDITS, chapters: [] }
    const NEXT = { to: '/watch/8', state: null, label: 'Busboys 2 (2027)' }

    type PlayMarkedProps = { next?: PlayerTitle['next'] }

    // A video with an intro at 0:40 to 1:40 and credits from 5500 s to 5700 s, a scene after them.
    const playMarked = ({ next = null }: PlayMarkedProps = {}) => {
      const { container } = renderPlayer({
        ui: (
          <Routes>
            <Route
              path="/"
              element={
                <TestPlayer
                  media={mediaItem({ container: 'mp4' })}
                  backTo="/libraries/2"
                  next={next}
                  markers={MARKERS}
                />
              }
            />
            <Route path="watch/:id" element={<p>Playing the next video</p>} />
          </Routes>
        ),
      })
      const video = container.querySelector('video')
      if (!video) throw new Error('no video')
      return video
    }

    it('offers Skip intro inside the intro only, which jumps to its end', async () => {
      const video = playMarked()
      timeTo({ video, time: 20 })
      expect(screen.queryByRole('button', { name: 'Skip intro' })).toBeNull()
      timeTo({ video, time: 45 })
      await userEvent.click(screen.getByRole('button', { name: 'Skip intro' }))
      expect(video.currentTime).toBe(100)
      timeTo({ video, time: 100 })
      expect(screen.queryByRole('button', { name: 'Skip intro' })).toBeNull()
    })

    it('skips the intro by itself once, with a moment to undo it', async () => {
      usePlayerPrefs.setState({ autoSkipIntro: true })
      const video = playMarked()
      timeTo({ video, time: 41 })
      expect(video.currentTime).toBe(100)
      timeTo({ video, time: 100 })
      await userEvent.click(screen.getByRole('button', { name: 'Undo skip' }))
      expect(video.currentTime).toBe(41)
      // Once per title: back in the intro, it waits for a click.
      timeTo({ video, time: 41 })
      expect(video.currentTime).toBe(41)
      expect(screen.getByRole('button', { name: 'Skip intro' })).toBeInTheDocument()
    })

    it('counts down from the credits for as long as the viewer set, then plays what is next', async () => {
      usePlayerPrefs.setState({ autoplay: true, autoplayCountdownSeconds: 20 })
      const video = playMarked({ next: NEXT })
      timeTo({ video, time: CREDITS.start - 1 })
      expect(screen.queryByRole('region', { name: 'Busboys 2 (2027)' })).toBeNull()
      timeTo({ video, time: CREDITS.start + 5 })
      const card = screen.getByRole('region', { name: 'Busboys 2 (2027)' })
      expect(within(card).getByText('Plays in 15 seconds')).toBeInTheDocument()
      expect(within(card).getByText('A scene follows the credits')).toBeInTheDocument()
      timeTo({ video, time: CREDITS.start + 20 })
      expect(await screen.findByText('Playing the next video')).toBeInTheDocument()
    })

    it('stays for the credits after Watch credits, and offers Skip credits to the scene after them', async () => {
      usePlayerPrefs.setState({ autoplay: true })
      const video = playMarked({ next: NEXT })
      timeTo({ video, time: CREDITS.start + 1 })
      await userEvent.click(screen.getByRole('button', { name: 'Watch credits' }))
      timeTo({ video, time: CREDITS.start + 30 })
      expect(screen.queryByText('Playing the next video')).toBeNull()
      await userEvent.click(screen.getByRole('button', { name: 'Skip credits' }))
      expect(video.currentTime).toBe(CREDITS.end)
      timeTo({ video, time: LENGTH - 1 })
      expect(screen.queryByRole('button', { name: 'Skip credits' })).toBeNull()
    })
  })

  it('offers no next video when none came with it, and Next has nothing to press', () => {
    renderPlayer({
      ui: <TestPlayer media={mediaItem({ container: 'mp4' })} backTo="/libraries/2" />,
    })
    expect(screen.queryByRole('link', { name: /^Up next/ })).toBeNull()
    expect(screen.getByRole('button', { name: 'Nothing up next' })).toBeDisabled()
  })

  it('steps down through every conversion before giving up', async () => {
    // Says it can stream, but this pretend browser has no MediaSource to stream into.
    setBrowserSupport((mime) => !mime.includes('mlpa'))
    setStreamSupport(() => true)
    renderPlayer({
      ui: <TestPlayer media={mediaItem({ audioCodec: 'truehd' })} backTo="/libraries/2" />,
    })
    expect(await screen.findByText("This video can't play in this browser.")).toBeInTheDocument()
    expect(screen.getByText("This browser can't play converted video.")).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Try playing anyway' })).toBeNull()
  })
})

describe('the player’s Back', () => {
  beforeEach(() => {
    setBrowserSupport((mime) => !mime.startsWith('video/x-matroska'))
    stubTracks()
  })

  const app = (media = mediaItem({ container: 'mp4' })) => (
    <Routes>
      <Route path="movies/3" element={<p>The movie</p>} />
      <Route path="libraries/2" element={<p>The library</p>} />
      <Route path="watch/7" element={<TestPlayer media={media} backTo="/libraries/2" />} />
    </Routes>
  )

  it('goes back to the page that opened the player', async () => {
    renderPlayer({ ui: app(), route: '/watch/7', behind: ['/libraries/2', '/movies/3'] })
    await userEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(await screen.findByText('The movie')).toBeInTheDocument()
  })

  it('goes back there on Escape too', async () => {
    renderPlayer({ ui: app(), route: '/watch/7', behind: ['/movies/3'] })
    press('Escape')
    expect(await screen.findByText('The movie')).toBeInTheDocument()
  })

  it('puts Playback info away on Escape before it goes back', async () => {
    spies.push(
      spyOn(api, 'getStreams').mockImplementation(async () => ({ video: null, audio: [] })),
    )
    renderPlayer({ ui: app(), route: '/watch/7', behind: ['/movies/3'] })
    await userEvent.click(screen.getByRole('button', { name: /^Playback:/ }))
    const menu = await screen.findByRole('dialog', { name: 'Playback' })
    await userEvent.click(within(menu).getByRole('button', { name: 'Playback info' }))
    expect(screen.getByRole('dialog', { name: 'Playback info' })).toBeInTheDocument()
    press('Escape')
    expect(screen.queryByRole('dialog', { name: 'Playback info' })).toBeNull()
    expect(screen.queryByText('The movie')).toBeNull()
    press('Escape')
    expect(await screen.findByText('The movie')).toBeInTheDocument()
  })

  it("leaves a host dialog's keys to it, Escape included", async () => {
    const { container } = renderPlayer({
      ui: (
        <Routes>
          <Route path="movies/3" element={<p>The movie</p>} />
          <Route
            path="watch/7"
            element={
              <>
                <TestPlayer media={mediaItem({ container: 'mp4' })} backTo="/libraries/2" />
                <dialog open aria-label="Open a link">
                  <input aria-label="Link" />
                  <button type="button">Open</button>
                </dialog>
              </>
            }
          />
        </Routes>
      ),
      route: '/watch/7',
      behind: ['/movies/3'],
    })
    const video = container.querySelector('video')
    if (!video) throw new Error('no video')
    const host = screen.getByRole('dialog', { name: 'Open a link' })
    const escape = fireEvent.keyDown(within(host).getByRole('textbox', { name: 'Link' }), {
      key: 'Escape',
    })
    expect(escape).toBe(true)
    fireEvent.keyDown(within(host).getByRole('button', { name: 'Open' }), { key: 'l' })
    expect(video.currentTime).toBe(0)
    expect(screen.queryByText('The movie')).toBeNull()
    expect(screen.getByRole('button', { name: 'Back' })).toBeInTheDocument()
  })

  it('goes back there from a video that cannot play', async () => {
    renderPlayer({ ui: app(mediaItem()), route: '/watch/7', behind: ['/movies/3'] })
    await userEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(await screen.findByText('The movie')).toBeInTheDocument()
  })

  it('goes to the library when the player was opened straight from its address', async () => {
    renderPlayer({ ui: app(), route: '/watch/7' })
    await userEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(await screen.findByText('The library')).toBeInTheDocument()
  })

  it('replaces the player with the library, so the library has no way back into the video', async () => {
    const Arrival = () => <p>{`The library, by ${useNavigationType()}`}</p>
    renderPlayer({
      ui: (
        <Routes>
          <Route path="libraries/2" element={<Arrival />} />
          <Route
            path="watch/7"
            element={<TestPlayer media={mediaItem({ container: 'mp4' })} backTo="/libraries/2" />}
          />
        </Routes>
      ),
      route: '/watch/7',
    })
    await userEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(await screen.findByText('The library, by REPLACE')).toBeInTheDocument()
  })
})

describe('the player chrome', () => {
  beforeEach(() => {
    stubTracks()
    spies.push(spyOn(api, 'getSubtitles').mockImplementation(async () => []))
    // The HDR file is probed for Dolby Vision as it plays.
    spies.push(
      spyOn(api, 'getStreams').mockImplementation(async () => ({ video: null, audio: [] })),
    )
  })

  const uhd = mediaItem({
    container: 'mp4',
    title: 'Busboys',
    year: 2026,
    width: 3840,
    height: 2160,
    hdr: true,
    isDolbyVisionOnly: false,
  })

  it('says under the title what is playing, at the far end how, and the pills say what each is set to', async () => {
    renderPlayer({ ui: <TestPlayer media={uhd} backTo="/libraries/2" /> })
    expect(screen.getByRole('heading', { level: 1, name: 'Busboys' })).toBeInTheDocument()
    expect(screen.getByText(/2026$/)).toBeInTheDocument()
    const playingAs = screen.getByRole('list', { name: 'Playing as' })
    expect(within(playingAs).getByLabelText('Video resolution: 4K')).toHaveTextContent('4K')
    expect(within(playingAs).getByText('HEVC')).toBeInTheDocument()
    expect(within(playingAs).getByText('HDR')).toBeInTheDocument()
    expect(within(playingAs).getByText('Direct play')).toBeInTheDocument()
    expect(within(screen.getByRole('banner')).getByText(/^\d{1,2}:\d{2}/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Subtitles: Off' })).toHaveTextContent(
      'Subtitles · Off',
    )
    expect(await screen.findByRole('button', { name: 'Audio: English 5.1' })).toHaveTextContent(
      'Audio · English 5.1',
    )
    expect(screen.getByRole('button', { name: 'Playback: 4K · Direct play' })).toHaveTextContent(
      /^4K · Direct play$/,
    )
    expect(screen.getByRole('button', { name: 'Full screen (f)' })).toHaveTextContent('Full screen')
  })

  it("draws the title's art on a row of its own, and the year the art leaves out under it", () => {
    const film = mediaItem({ ...uhd, title: 'Busboys (2026)' })
    renderPlayer({
      ui: (
        <TestPlayer
          media={film}
          backTo="/libraries/2"
          logo={{ url: '/art/busboys.png', name: 'Busboys' }}
        />
      ),
    })
    const heading = screen.getByRole('heading', { level: 1, name: 'Busboys' })
    expect(within(heading).getByRole('img', { name: 'Busboys' })).toHaveAttribute(
      'src',
      '/art/busboys.png',
    )
    expect(screen.getByText(/2026$/)).toBeInTheDocument()
  })

  it('heads an episode with its show, its own title under it, then its season and number, and spells the show out when the art fails', () => {
    const episode = mediaItem({
      ...uhd,
      item: itemSummary({
        type: ITEM_TYPES.episode,
        title: 'Half Loop',
        year: 2022,
        show: { id: 9, title: 'Severance' },
        season: 1,
        episode: 2,
      }),
    })
    renderPlayer({
      ui: (
        <TestPlayer
          media={episode}
          backTo="/libraries/2"
          logo={{ url: '/art/show.png', name: 'Severance' }}
        />
      ),
    })
    const heading = screen.getByRole('heading', { level: 1, name: 'Severance' })
    expect(screen.getByText('Half Loop')).toBeInTheDocument()
    expect(screen.getByText(/^S01 · E02 · .+ · 2022$/)).toBeInTheDocument()
    fireEvent.error(within(heading).getByRole('img', { name: 'Severance' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Severance' })).toHaveTextContent(
      'Severance',
    )
    expect(screen.queryByRole('img', { name: 'Severance' })).toBeNull()
  })

  it('links the title to its page when the host gives one, and to nothing when it does not', () => {
    const { unmount } = renderPlayer({
      ui: <TestPlayer media={uhd} backTo="/libraries/2" homeTo="/movies/40" />,
    })
    const heading = screen.getByRole('heading', { level: 1, name: 'Busboys' })
    expect(within(heading).getByRole('link', { name: 'Busboys' })).toHaveAttribute(
      'href',
      '/movies/40',
    )
    unmount()
    renderPlayer({ ui: <TestPlayer media={uhd} backTo="/libraries/2" /> })
    expect(
      within(screen.getByRole('heading', { level: 1, name: 'Busboys' })).queryByRole('link'),
    ).toBeNull()
  })

  it('opens one menu at a time and gives focus back to its pill', async () => {
    renderPlayer({ ui: <TestPlayer media={uhd} backTo="/libraries/2" /> })
    const audioPill = await screen.findByRole('button', { name: 'Audio: English 5.1' })
    await userEvent.click(audioPill)
    expect(audioPill).toHaveAttribute('aria-expanded', 'true')
    const menu = screen.getByRole('dialog', { name: 'Audio' })
    expect(document.activeElement).toBe(within(menu).getByRole('radio', { name: /English/ }))
    // A key press on another pill switches straight to its menu, keyboard and all.
    fireEvent.click(screen.getByRole('button', { name: 'Subtitles: Off' }))
    const subtitleMenu = screen.getByRole('dialog', { name: 'Subtitles' })
    expect(document.activeElement).toBe(within(subtitleMenu).getByRole('radio', { name: 'Off' }))
    fireEvent.click(audioPill)
    press('Escape')
    expect(screen.queryByRole('dialog', { name: 'Audio' })).toBeNull()
    expect(document.activeElement).toBe(audioPill)
    expect(audioPill).toHaveAttribute('aria-expanded', 'false')

    const subtitlesPill = screen.getByRole('button', { name: 'Subtitles: Off' })
    await userEvent.click(subtitlesPill)
    expect(screen.getByRole('dialog', { name: 'Subtitles' })).toBeInTheDocument()
    await userEvent.click(subtitlesPill)
    expect(screen.queryByRole('dialog', { name: 'Subtitles' })).toBeNull()
    expect(document.activeElement).toBe(subtitlesPill)

    await userEvent.click(screen.getByRole('button', { name: /^Playback:/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Close menu' }))
    expect(screen.queryByRole('dialog', { name: 'Playback' })).toBeNull()

    await userEvent.click(screen.getByRole('button', { name: /^Playback:/ }))
    await userEvent.click(screen.getByRole('slider', { name: 'Seek' }))
    expect(screen.queryByRole('dialog', { name: 'Playback' })).toBeNull()
  })

  it('offers no heart in the top bar, and keeps the line of what the title is', () => {
    const { container } = renderPlayer({
      ui: <TestPlayer media={uhd} backTo="/libraries/2" />,
    })
    expect(screen.queryByRole('button', { name: 'Favourite' })).toBeNull()
    expect(container.querySelector('header .about')).not.toBeNull()
  })

  it('shows a large play mark while paused, and drops it once the video plays', () => {
    const { container } = renderPlayer({
      ui: <TestPlayer media={uhd} backTo="/libraries/2" />,
    })
    const video = container.querySelector('video')
    if (!video) throw new Error('no video')
    expect(container.querySelector('.paused')).toHaveAttribute('aria-hidden', 'true')
    act(() => {
      video.dispatchEvent(new Event('play'))
      video.dispatchEvent(new Event('playing'))
    })
    expect(container.querySelector('.paused')).toBeNull()
    expect(screen.getByRole('button', { name: 'Pause (k)' })).toBeInTheDocument()
  })

  it('teaches the keys once, when the first video ever starts, and never again', async () => {
    usePlayerPrefs.setState({ hasSeenShortcutsTip: false })
    const first = renderPlayer({
      ui: <TestPlayer media={uhd} backTo="/libraries/2" />,
    })
    const video = first.container.querySelector('video')
    if (!video) throw new Error('no video')
    expect(screen.queryByRole('complementary', { name: 'Play with your keyboard' })).toBeNull()
    act(() => {
      video.dispatchEvent(new Event('play'))
      video.dispatchEvent(new Event('playing'))
    })
    const tip = screen.getByRole('complementary', { name: 'Play with your keyboard' })
    expect(within(tip).getByText('Play or pause')).toBeInTheDocument()
    expect(within(tip).getByText('All shortcuts')).toBeInTheDocument()
    expect(usePlayerPrefs.getState().hasSeenShortcutsTip).toBe(true)
    // The keys it teaches still work while it shows.
    press('l')
    expect(video.currentTime).toBe(10)
    await userEvent.click(within(tip).getByRole('button', { name: 'Got it' }))
    expect(screen.queryByRole('complementary', { name: 'Play with your keyboard' })).toBeNull()
    first.unmount()

    const second = renderPlayer({
      ui: <TestPlayer media={uhd} backTo="/libraries/2" />,
    })
    const again = second.container.querySelector('video')
    if (!again) throw new Error('no video')
    act(() => {
      again.dispatchEvent(new Event('play'))
      again.dispatchEvent(new Event('playing'))
    })
    expect(screen.queryByRole('complementary', { name: 'Play with your keyboard' })).toBeNull()
  })

  it('puts the keyboard tip away once the full list is opened', () => {
    usePlayerPrefs.setState({ hasSeenShortcutsTip: false })
    const { container } = renderPlayer({
      ui: <TestPlayer media={uhd} backTo="/libraries/2" />,
    })
    const video = container.querySelector('video')
    if (!video) throw new Error('no video')
    act(() => {
      video.dispatchEvent(new Event('play'))
      video.dispatchEvent(new Event('playing'))
    })
    press('?')
    expect(screen.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeInTheDocument()
    press('Escape')
    expect(screen.queryByRole('complementary', { name: 'Play with your keyboard' })).toBeNull()
  })

  it('skips either way from the bar, further on quick presses, and back to the start', async () => {
    const { container } = renderPlayer({
      ui: <TestPlayer media={uhd} backTo="/libraries/2" />,
    })
    const video = container.querySelector('video')
    if (!video) throw new Error('no video')
    await userEvent.click(screen.getByRole('button', { name: 'Forward 10 seconds (l)' }))
    expect(video.currentTime).toBe(10)
    expect(screen.getByText('+10')).toBeInTheDocument()
    expect(screen.getByText('Forward 10 seconds')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Forward 10 seconds (l)' }))
    expect(video.currentTime).toBe(30)
    expect(screen.getByText('+20')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Back 10 seconds (j)' }))
    expect(video.currentTime).toBe(20)
    expect(screen.getByText('-10')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Back to the start (Home)' }))
    expect(video.currentTime).toBe(0)
  })
})

// Last in the file: with the fake timers ahead of them, the Back tests above time out.
describe('the controls fading out', () => {
  const IDLE_MS = CONTROLS_LINGER_SECONDS.initial * 1_000
  beforeEach(() => {
    stubTracks()
    jest.useFakeTimers()
  })
  afterEach(() => jest.useRealTimers())

  const renderIdle = () =>
    renderPlayer({
      ui: <TestPlayer media={mediaItem({ container: 'mp4' })} backTo="/libraries/2" />,
    })
  const bar = () => screen.getByRole('slider', { name: 'Seek' }).closest('.controls')
  const idle = (ms: number) => act(() => jest.advanceTimersByTime(ms))

  it('hides the controls and the cursor after three idle seconds, paused or not', () => {
    const { container } = renderIdle()
    idle(IDLE_MS - 1)
    expect(bar()).not.toHaveClass('hidden')
    idle(1)
    expect(bar()).toHaveClass('hidden')
    expect(container.querySelector('.chrome')).toHaveClass('chromeHidden')
    expect(container.querySelector('.stage')).toHaveClass('idle')
  })

  it.each([
    ['a mouse move', () => fireEvent.pointerMove(screen.getByRole('slider', { name: 'Seek' }))],
    ['a key press', () => press('x')],
    ['a click', () => fireEvent.pointerDown(screen.getByRole('slider', { name: 'Seek' }))],
  ])('brings them back on %s, and hides them again three seconds later', (_name, wake) => {
    renderIdle()
    idle(IDLE_MS)
    expect(bar()).toHaveClass('hidden')
    act(() => wake())
    expect(bar()).not.toHaveClass('hidden')
    idle(IDLE_MS - 1)
    expect(bar()).not.toHaveClass('hidden')
    idle(1)
    expect(bar()).toHaveClass('hidden')
  })

  it('lingers as long as the setting says, kept to between three and ten seconds', () => {
    usePlayerPrefs.getState().setControlsLingerSeconds(8)
    renderIdle()
    idle(7_999)
    expect(bar()).not.toHaveClass('hidden')
    idle(1)
    expect(bar()).toHaveClass('hidden')
    act(() => usePlayerPrefs.getState().setControlsLingerSeconds(1))
    expect(usePlayerPrefs.getState().controlsLingerSeconds).toBe(CONTROLS_LINGER_SECONDS.min)
    act(() => usePlayerPrefs.getState().setControlsLingerSeconds(30))
    expect(usePlayerPrefs.getState().controlsLingerSeconds).toBe(CONTROLS_LINGER_SECONDS.max)
  })

  it('hides them although a control still has focus', () => {
    renderIdle()
    act(() => screen.getByRole('button', { name: 'Play (k)' }).focus())
    idle(IDLE_MS)
    expect(bar()).toHaveClass('hidden')
  })

  it('hides them while a menu is open', () => {
    renderIdle()
    act(() => screen.getByRole('button', { name: /^Playback:/ }).click())
    expect(screen.getByRole('dialog', { name: 'Playback' })).toBeInTheDocument()
    idle(IDLE_MS)
    expect(bar()).toHaveClass('hidden')
  })

  it('counts a key pressed on the volume slider as stirring', () => {
    renderIdle()
    idle(IDLE_MS - 1)
    fireEvent.keyDown(screen.getByRole('slider', { name: 'Volume' }), { key: 'ArrowLeft' })
    idle(1)
    expect(bar()).not.toHaveClass('hidden')
  })
})
