import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test'
import {
  ACCOUNT_TICKET_SECONDS,
  ITEM_TYPES,
  type MediaMarkers,
  type MediaTracks,
  PLAY_LINK_MAX_NEXT,
  SESSION_KINDS,
  TITLE_DISPLAYS,
  type ViewingSession,
  playLinkFor,
  type SubtitleTrack,
} from '@raven/core'
import { Toaster, useMediaOrigin } from '@raven/ui'
import { KEY_PREFIXES, usePlayerPrefs } from '@raven/ui/headless'
import { QueryClient } from '@tanstack/react-query'
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { WatchProbe } from '@/test/watchProbe'
import { WatchPlayer as Player, WatchPage } from '@/pages/WatchPage/WatchPage'
import { api } from '@/lib/api'
import { ravenPlayer } from '@/lib/ravenPlayer'
import { fakeAccount } from '@/test/authClient'
import { setBrowserSupport } from '@/test/canPlay'
import { bugReport, itemDetails, itemSummary, mediaItem } from '@/test/fixtures'
import { held } from '@/test/held'
import { renderWithProviders } from '@/test/render'
import { ravenVersion } from '@/lib/version'

const NO_MARKERS: MediaMarkers = { intro: null, credits: null, chapters: [] }

const SINGLE: ViewingSession = { kind: SESSION_KINDS.single }
const QUEUE: ViewingSession = { kind: SESSION_KINDS.queue }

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
// What the player reads beside the video: its tracks and its markers, none by default.
const stubPlayerReads = (tracks: MediaTracks = TRACKS) =>
  spies.push(
    spyOn(api, 'getTracks').mockImplementation(async () => tracks),
    spyOn(api, 'getMarkers').mockImplementation(async () => NO_MARKERS),
  )

type PlayingAtProps = { video: HTMLVideoElement; seconds: number }

// A title this browser plays, playing at `seconds` into the file.
const playingAt = ({ video, seconds }: PlayingAtProps) => {
  Object.defineProperties(video, {
    readyState: { value: HTMLMediaElement.HAVE_METADATA, configurable: true },
    currentTime: { value: seconds, writable: true, configurable: true },
  })
  act(() => {
    video.dispatchEvent(new Event('playing'))
    video.dispatchEvent(new Event('timeupdate'))
  })
}

afterEach(() => {
  cleanup()
  spies.splice(0).forEach((spy) => spy.mockRestore())
  useMediaOrigin.setState({ pick: null })
})

describe('Player escape feedback', () => {
  beforeEach(() => setBrowserSupport(() => false))

  it('keeps successful clipboard feedback owned by the browser host', async () => {
    const clipboard = spyOn(navigator.clipboard, 'writeText').mockImplementation(async () => {})
    spies.push(clipboard)
    renderWithProviders({
      ui: (
        <Player
          media={mediaItem()}
          session={SINGLE}
          upNext={[]}
          played={[]}
          shuffledFrom={null}
          isFromStart={false}
          backTo="/libraries/2"
        />
      ),
    })
    await userEvent.click(await screen.findByRole('button', { name: 'Copy file link' }))
    expect(clipboard).toHaveBeenCalledWith(
      new URL('/api/media/7/file', window.location.origin).href,
    )
    expect(
      await screen.findByText('Link copied. Paste it into VLC or IINA to play it there.'),
    ).toBeInTheDocument()
  })

  it('shows the copyable URL if the browser refuses the clipboard', async () => {
    const clipboard = spyOn(navigator.clipboard, 'writeText').mockImplementation(async () => {
      throw new Error('Clipboard denied')
    })
    spies.push(clipboard)
    renderWithProviders({
      ui: (
        <Player
          media={mediaItem()}
          session={SINGLE}
          upNext={[]}
          played={[]}
          shuffledFrom={null}
          isFromStart={false}
          backTo="/libraries/2"
        />
      ),
    })
    await userEvent.click(await screen.findByRole('button', { name: 'Copy file link' }))
    expect(
      await screen.findByText(
        `Copy this link: ${new URL('/api/media/7/file', window.location.origin).href}`,
      ),
    ).toBeInTheDocument()
  })
})

describe('Player file link on the media plane', () => {
  beforeEach(() => setBrowserSupport(() => false))

  const lan = { kind: 'lan', url: 'https://raven.home.example' } as const

  it('copies a ticketed link on the picked origin and says how long it works', async () => {
    spies.push(
      spyOn(api, 'getMediaTicket').mockImplementation(async () => ({
        ticket: 'abc.def',
        expiresAt: Date.now() + 21_600_000,
      })),
    )
    const clipboard = spyOn(navigator.clipboard, 'writeText').mockImplementation(async () => {})
    spies.push(clipboard)
    renderWithProviders({
      ui: (
        <Player
          media={mediaItem()}
          session={SINGLE}
          upNext={[]}
          played={[]}
          shuffledFrom={null}
          isFromStart={false}
          backTo="/libraries/2"
        />
      ),
    })
    // The page sets its own origin as it mounts; this one stands for a proxied page's.
    act(() => useMediaOrigin.setState({ pick: { origin: lan, at: Date.now() } }))
    // The link is built from the ticket, so the click waits until the page holds one.
    await waitFor(async () => {
      await userEvent.click(await screen.findByRole('button', { name: 'Copy file link' }))
      expect(clipboard).toHaveBeenLastCalledWith(
        'https://raven.home.example/api/media/7/file?t=abc.def',
      )
    })
    expect(api.getMediaTicket).toHaveBeenCalledWith(7)
    expect(
      await screen.findByText(
        'Link copied. Paste it into VLC or IINA to play it there; it works for 6 hours.',
      ),
    ).toBeInTheDocument()
  })

  it("says a link copied with accounts on works for up to an account ticket's five minutes", async () => {
    spies.push(
      spyOn(api, 'getMediaTicket').mockImplementation(async () => ({
        ticket: 'account.abc',
        expiresAt: Date.now() + ACCOUNT_TICKET_SECONDS * 1000,
      })),
    )
    spies.push(spyOn(navigator.clipboard, 'writeText').mockImplementation(async () => {}))
    renderWithProviders({
      ui: (
        <Player
          media={mediaItem()}
          session={SINGLE}
          upNext={[]}
          played={[]}
          shuffledFrom={null}
          isFromStart={false}
          backTo="/libraries/2"
        />
      ),
      account: fakeAccount(),
    })
    // The page sets its own origin as it mounts; this one stands for a proxied page's.
    act(() => useMediaOrigin.setState({ pick: { origin: lan, at: Date.now() } }))
    await waitFor(async () => {
      await userEvent.click(await screen.findByRole('button', { name: 'Copy file link' }))
      expect(navigator.clipboard.writeText).toHaveBeenLastCalledWith(
        'https://raven.home.example/api/media/7/file?t=account.abc',
      )
    })
    expect(
      await screen.findByText(
        'Link copied. Paste it into VLC or IINA to play it there; it works for up to 5 minutes.',
      ),
    ).toBeInTheDocument()
  })

  it("copies the web host link on a page whose /api is raven itself, with today's message", async () => {
    const clipboard = spyOn(navigator.clipboard, 'writeText').mockImplementation(async () => {})
    spies.push(clipboard)
    renderWithProviders({
      ui: (
        <Player
          media={mediaItem()}
          session={SINGLE}
          upNext={[]}
          played={[]}
          shuffledFrom={null}
          isFromStart={false}
          backTo="/libraries/2"
        />
      ),
    })
    await userEvent.click(await screen.findByRole('button', { name: 'Copy file link' }))
    expect(clipboard).toHaveBeenCalledWith(
      new URL('/api/media/7/file', window.location.origin).href,
    )
    expect(
      await screen.findByText('Link copied. Paste it into VLC or IINA to play it there.'),
    ).toBeInTheDocument()
  })
})

describe('WatchPlayer Report this error', () => {
  beforeEach(() => setBrowserSupport(() => false))

  it('sends the report to the server with this build of raven, and says so in a toast', async () => {
    const report = spyOn(api, 'reportPlaybackError').mockImplementation(async (diagnostics) =>
      bugReport({ diagnostics }),
    )
    spies.push(report)
    renderWithProviders({
      ui: (
        <>
          <Player
            media={mediaItem()}
            session={SINGLE}
            upNext={[]}
            played={[]}
            shuffledFrom={null}
            isFromStart={false}
            backTo="/libraries/2"
          />
          <Toaster />
        </>
      ),
    })
    await userEvent.click(await screen.findByRole('button', { name: 'Report this error' }))
    expect(report).toHaveBeenCalledTimes(1)
    expect(report.mock.calls[0]?.[0] ?? null).toMatchObject({
      title: mediaItem().title,
      media: { id: mediaItem().id, fileName: mediaItem().fileName },
      app: { version: ravenVersion },
    })
    expect(
      await screen.findByText('Error reported. The admin has been sent the details.'),
    ).toBeInTheDocument()
  })
})

describe('Player progress', () => {
  it('does not overwrite the saved position when the video never started', async () => {
    const saveSpy = spyOn(api, 'saveProgress').mockImplementation(async () => undefined)
    const { container, unmount } = renderWithProviders({
      ui: (
        <Player
          media={mediaItem({ container: 'mp4', position: 600 })}
          session={SINGLE}
          upNext={[]}
          played={[]}
          shuffledFrom={null}
          isFromStart={false}
          backTo="/libraries/2"
        />
      ),
    })
    act(() => {
      container.querySelector('video')!.dispatchEvent(new Event('pause'))
    })
    unmount()
    const saved = [...saveSpy.mock.calls]
    saveSpy.mockRestore()
    expect(saved).toEqual([])
  })

  it('reads the lists again only once the last position is saved, so they show the new spot', async () => {
    stubPlayerReads()
    spies.push(spyOn(api, 'recordPlay').mockImplementation(async () => undefined))
    const saving = held<void>()
    const saveSpy = spyOn(api, 'saveProgress').mockImplementation(() => saving.promise)
    spies.push(saveSpy)
    const client = new QueryClient()
    client.setQueryData(KEY_PREFIXES.home, [])
    const { container, unmount } = renderWithProviders({
      ui: (
        <Player
          media={mediaItem({ container: 'mp4' })}
          session={SINGLE}
          upNext={[]}
          played={[]}
          shuffledFrom={null}
          isFromStart={false}
          backTo="/libraries/2"
        />
      ),
      client,
    })
    act(() => {
      container.querySelector('video')!.dispatchEvent(new Event('playing'))
    })
    unmount()
    expect(saveSpy).toHaveBeenCalledTimes(1)
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(client.getQueryState(KEY_PREFIXES.home)?.isInvalidated).toBe(false)

    saving.answer()

    await waitFor(() => expect(client.getQueryState(KEY_PREFIXES.home)?.isInvalidated).toBe(true))
  })
})

describe('WatchPage opened again', () => {
  // The app's own cache: a video read a moment ago is not read again.
  const sitting = () => {
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000 } } })
    client.setQueryData(KEY_PREFIXES.media(7), mediaItem({ container: 'mp4' }))
    return client
  }

  // The page's own cache, and what the link that opened the page carries.
  type OpenWatchPageProps = { client: QueryClient; state?: unknown }

  const openWatchPage = ({ client, state }: OpenWatchPageProps) =>
    renderWithProviders({
      ui: (
        <Routes>
          <Route path="watch/:id" element={<WatchPage />} />
        </Routes>
      ),
      route: '/watch/7',
      state,
      client,
    })

  it('starts a title left part way from that spot, though the page read the video before it played', async () => {
    stubPlayerReads()
    spies.push(
      spyOn(api, 'recordPlay').mockImplementation(async () => undefined),
      spyOn(api, 'saveProgress').mockImplementation(async () => undefined),
    )
    const client = sitting()
    const first = openWatchPage({ client })
    const video = first.container.querySelector('video')
    if (!video) throw new Error('no video')
    playingAt({ video, seconds: 42.7 })
    first.unmount()

    openWatchPage({ client })

    expect(await screen.findByText('Resumed at 0:42')).toBeInTheDocument()
  })

  it("takes the server's word for the spot once the save is in, as for a title left in its credits", async () => {
    stubPlayerReads()
    const watched = mediaItem({ container: 'mp4', watched: true })
    spies.push(
      spyOn(api, 'recordPlay').mockImplementation(async () => undefined),
      spyOn(api, 'saveProgress').mockImplementation(async () => undefined),
      spyOn(api, 'getMedia').mockImplementation(async () => watched),
    )
    const client = sitting()
    const { container, unmount } = openWatchPage({ client })
    const video = container.querySelector('video')
    if (!video) throw new Error('no video')
    playingAt({ video, seconds: 42.7 })
    unmount()

    await waitFor(() => expect(client.getQueryData(KEY_PREFIXES.media(7))).toEqual(watched))
  })

  it('leaves the saved spot alone when the video never started', async () => {
    stubPlayerReads()
    const client = sitting()
    client.setQueryData(KEY_PREFIXES.media(7), mediaItem({ container: 'mp4', position: 600 }))
    const { unmount } = openWatchPage({ client, state: { isFromStart: true } })
    unmount()

    expect(client.getQueryData(KEY_PREFIXES.media(7))).toEqual(
      mediaItem({ container: 'mp4', position: 600 }),
    )
  })
})

describe('Player history', () => {
  it('records a play the first time the video plays, and only then', async () => {
    stubPlayerReads()
    const played = spyOn(api, 'recordPlay').mockImplementation(async () => undefined)
    const { container } = renderWithProviders({
      ui: (
        <Player
          media={mediaItem({ container: 'mp4' })}
          session={SINGLE}
          upNext={[]}
          played={[]}
          shuffledFrom={null}
          isFromStart={false}
          backTo="/libraries/2"
        />
      ),
    })
    const video = container.querySelector('video')!
    expect(played).not.toHaveBeenCalled()
    act(() => {
      video.dispatchEvent(new Event('playing'))
      video.dispatchEvent(new Event('playing'))
    })
    const calls = [...played.mock.calls]
    played.mockRestore()
    expect(calls).toEqual([[7]])
  })
})

describe('shared player capability module', () => {
  it('uses the public canPlay module mock inside the built player', () => {
    setBrowserSupport(() => false)
    const { container } = renderWithProviders({
      ui: (
        <Player
          media={mediaItem({ container: 'mp4' })}
          session={SINGLE}
          upNext={[]}
          played={[]}
          shuffledFrom={null}
          isFromStart={false}
          backTo="/libraries/2"
        />
      ),
    })
    expect(container.querySelector('video')).toBeNull()
    expect(screen.getByText("This video can't play in this browser.")).toBeInTheDocument()
  })
})

describe('WatchPlayer up next', () => {
  beforeEach(() => stubPlayerReads())

  it('plays the next video in line once this one ends, and offers it sooner', async () => {
    const upNext = [
      mediaItem({ id: 8, title: 'Busboys 2 (2027)', container: 'mp4' }),
      mediaItem({ id: 9, title: 'Busboys 3 (2028)', container: 'mp4' }),
    ]
    const { container } = renderWithProviders({
      ui: (
        <Routes>
          <Route
            path="/"
            element={
              <Player
                media={mediaItem({ container: 'mp4' })}
                session={QUEUE}
                upNext={upNext}
                played={[]}
                shuffledFrom={null}
                isFromStart={false}
                backTo="/libraries/2"
              />
            }
          />
          <Route path="watch/:id" element={<WatchProbe />} />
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
    expect(await screen.findByText('Playing 8, then 9')).toBeInTheDocument()
  })
})

describe('WatchPlayer title art', () => {
  beforeEach(() => stubPlayerReads())

  const episode = mediaItem({
    container: 'mp4',
    item: itemSummary({
      id: 41,
      type: ITEM_TYPES.episode,
      title: 'Half Loop',
      show: { id: 4, title: 'Severance' },
      season: 1,
      episode: 2,
    }),
  })

  const stubShow = () => {
    const getItem = spyOn(api, 'getItem').mockImplementation(async () =>
      itemDetails({ id: 4, type: ITEM_TYPES.show, title: 'Severance', logoVersion: 'l1' }),
    )
    spies.push(getItem)
    return getItem
  }

  it("heads an episode with its show's logo, linked to the show, its own title and number under it", async () => {
    const getItem = stubShow()
    renderWithProviders({
      ui: (
        <Player
          media={episode}
          session={SINGLE}
          upNext={[]}
          played={[]}
          shuffledFrom={null}
          isFromStart={false}
          backTo="/libraries/2"
        />
      ),
    })
    const logo = await screen.findByRole('img', { name: 'Severance' })
    expect(logo.getAttribute('src') ?? '').toContain('/pictures/items/4/logo/l1')
    expect(screen.getByRole('link', { name: 'Severance' })).toHaveAttribute('href', '/shows/4')
    expect(screen.getByText('Half Loop')).toBeInTheDocument()
    expect(screen.getByText(/^S01 · E02/)).toBeInTheDocument()
    expect(getItem).toHaveBeenCalledWith(4)
  })

  it('draws the logo even when Settings spells titles out elsewhere', async () => {
    const getItem = stubShow()
    renderWithProviders({
      ui: (
        <Player
          media={episode}
          session={SINGLE}
          upNext={[]}
          played={[]}
          shuffledFrom={null}
          isFromStart={false}
          backTo="/libraries/2"
        />
      ),
      display: { titles: TITLE_DISPLAYS.text },
    })
    expect(await screen.findByRole('img', { name: 'Severance' })).toBeInTheDocument()
    expect(getItem).toHaveBeenCalledWith(4)
  })

  it('spells the title out in its display face when the show has no logo', async () => {
    const getItem = spyOn(api, 'getItem').mockImplementation(async () =>
      itemDetails({ id: 4, type: ITEM_TYPES.show, title: 'Severance', logoVersion: null }),
    )
    spies.push(getItem)
    renderWithProviders({
      ui: (
        <Player
          media={episode}
          session={SINGLE}
          upNext={[]}
          played={[]}
          shuffledFrom={null}
          isFromStart={false}
          backTo="/libraries/2"
        />
      ),
    })
    await waitFor(() => expect(getItem).toHaveBeenCalledWith(4))
    expect(screen.queryByRole('img', { name: 'Severance' })).toBeNull()
    expect(screen.getByRole('heading', { level: 1, name: 'Severance' })).toBeInTheDocument()
  })
})

describe('WatchPlayer sessions', () => {
  beforeEach(() => stubPlayerReads())

  it('plays the next of the session, as the server finds it, once this one ends', async () => {
    const show: ViewingSession = { kind: SESSION_KINDS.show }
    const asked = spyOn(api, 'nextInSession').mockImplementation(async () =>
      mediaItem({ id: 8, title: 'Busboys 2 (2027)', container: 'mp4' }),
    )
    spies.push(asked)
    const { container } = renderWithProviders({
      ui: (
        <Routes>
          <Route
            path="/"
            element={
              <Player
                media={mediaItem({ container: 'mp4' })}
                session={show}
                upNext={[]}
                played={[]}
                shuffledFrom={null}
                isFromStart={false}
                backTo="/libraries/2"
              />
            }
          />
          <Route path="watch/:id" element={<WatchProbe />} />
        </Routes>
      ),
    })
    expect(await screen.findByRole('link', { name: /^Up next: Busboys 2/ })).toHaveAttribute(
      'href',
      '/watch/8',
    )
    expect(asked).toHaveBeenCalledWith({ id: 7, session: show })
    const video = container.querySelector('video')
    if (!video) throw new Error('no video')
    fireEvent(video, new Event('ended'))
    expect(await screen.findByText('Playing 8, then')).toBeInTheDocument()
  })

  it("offers the next season's first episode at a season's end, and waits for a click", async () => {
    const season: ViewingSession = { kind: SESSION_KINDS.season }
    const firstOfNext = mediaItem({
      id: 20,
      container: 'mp4',
      item: itemSummary({
        type: ITEM_TYPES.episode,
        title: 'Return',
        show: { id: 3, title: 'Busboys' },
        season: 2,
        episode: 1,
      }),
    })
    const asked = spyOn(api, 'nextInSession').mockImplementation(async ({ session }) =>
      session.kind === SESSION_KINDS.show ? firstOfNext : null,
    )
    spies.push(asked)
    usePlayerPrefs.setState({ autoplay: true })
    const playing = mediaItem({ container: 'mp4' })
    const { container } = renderWithProviders({
      ui: (
        <Routes>
          <Route
            path="/"
            element={
              <Player
                media={playing}
                session={season}
                upNext={[]}
                played={[]}
                shuffledFrom={null}
                isFromStart={false}
                backTo="/libraries/2"
              />
            }
          />
          <Route path="watch/:id" element={<WatchProbe />} />
        </Routes>
      ),
    })
    expect(await screen.findByRole('link', { name: /^Up next: Busboys/ })).toHaveAttribute(
      'href',
      '/watch/20',
    )
    expect(asked).toHaveBeenCalledWith({ id: 7, session: season })
    expect(asked).toHaveBeenCalledWith({ id: 7, session: { kind: SESSION_KINDS.show } })
    const video = container.querySelector('video')
    if (!video) throw new Error('no video')
    video.currentTime = (playing.duration ?? 0) - 5
    fireEvent(video, new Event('timeupdate'))
    const card = screen.getByRole('region', { name: 'Busboys · S02E01 · Return' })
    expect(within(card).getByText('Next season')).toBeInTheDocument()
    expect(within(card).getByText('Season 2, Episode 1')).toBeInTheDocument()
    fireEvent(video, new Event('ended'))
    expect(screen.queryByText(/^Playing 20/)).toBeNull()
    await userEvent.click(within(card).getByRole('button', { name: 'Play next season' }))
    expect(await screen.findByText('Playing 20, then')).toBeInTheDocument()
  })

  it('asks the server nothing for a video played on its own', async () => {
    const asked = spyOn(api, 'nextInSession')
    spies.push(asked)
    renderWithProviders({
      ui: (
        <Player
          media={mediaItem({ container: 'mp4' })}
          session={SINGLE}
          upNext={[]}
          played={[]}
          shuffledFrom={null}
          isFromStart={false}
          backTo="/libraries/2"
        />
      ),
    })
    expect(await screen.findByRole('button', { name: 'Nothing up next' })).toBeDisabled()
    expect(asked).not.toHaveBeenCalled()
  })
})

describe('WatchPlayer markers', () => {
  it("reads the video's markers and breaks the timeline at its chapters", async () => {
    const markers = spyOn(api, 'getMarkers').mockImplementation(async () => ({
      ...NO_MARKERS,
      chapters: [
        { start: 0, end: 2906.384, title: 'Opening' },
        { start: 2906.384, end: 5812.768, title: 'Part B' },
      ],
    }))
    spies.push(
      markers,
      spyOn(api, 'getTracks').mockImplementation(async () => TRACKS),
    )
    const { container } = renderWithProviders({
      ui: (
        <Player
          media={mediaItem({ container: 'mp4' })}
          session={SINGLE}
          upNext={[]}
          played={[]}
          shuffledFrom={null}
          isFromStart={false}
          backTo="/libraries/2"
        />
      ),
    })
    await waitFor(() => expect(container.querySelector('[style*="mask"]')).not.toBeNull())
    expect(markers).toHaveBeenCalledWith(7)
  })
})

describe('WatchPlayer Open in Raven', () => {
  const opened = () => {
    const open = spyOn(ravenPlayer, 'open').mockImplementation(() => {})
    spies.push(open)
    return open
  }

  const unplayableButtons = () =>
    within(screen.getByRole('region', { name: 'Busboys (2026)' }))
      .getAllByRole('button')
      .map((button) => button.textContent)
      .filter((name) => name !== 'Back')

  beforeEach(() => stubPlayerReads())

  it('offers nothing on Unplayable while this browser has not asked for it', async () => {
    setBrowserSupport(() => false)
    renderWithProviders({
      ui: (
        <Player
          media={mediaItem()}
          session={SINGLE}
          upNext={[]}
          played={[]}
          shuffledFrom={null}
          isFromStart={false}
          backTo="/libraries/2"
        />
      ),
    })
    await screen.findByRole('button', { name: 'Copy file link' })
    expect(screen.queryByRole('button', { name: 'Open in Raven' })).toBeNull()
  })

  it('offers nothing in the playback menu while this browser has not asked for it', async () => {
    renderWithProviders({
      ui: (
        <Player
          media={mediaItem({ container: 'mp4' })}
          session={SINGLE}
          upNext={[]}
          played={[]}
          shuffledFrom={null}
          isFromStart={false}
          backTo="/libraries/2"
        />
      ),
    })
    await userEvent.click(screen.getByRole('button', { name: /^Playback:/ }))
    const menu = await screen.findByRole('dialog', { name: 'Playback' })
    expect(within(menu).queryByRole('button', { name: 'Open in Raven' })).toBeNull()
  })

  it('offers it first on Unplayable once asked for, with the title and its up next', async () => {
    const open = opened()
    setBrowserSupport(() => false)
    usePlayerPrefs.setState({ opensInRavenPlayer: true })
    renderWithProviders({
      ui: (
        <Player
          media={mediaItem()}
          session={QUEUE}
          upNext={[mediaItem({ id: 8 }), mediaItem({ id: 9 })]}
          played={[]}
          shuffledFrom={null}
          isFromStart={false}
          backTo="/libraries/2"
        />
      ),
    })
    await screen.findByRole('button', { name: 'Copy file link' })
    expect(unplayableButtons()).toEqual([
      'Open in Raven',
      'Try playing anyway',
      'Copy file link',
      'Report this error',
    ])
    // The built library hashes its class names, so the tone is matched by its stem.
    expect(screen.getByRole('button', { name: 'Open in Raven' }).className).toMatch(/primary/)
    expect(screen.getByRole('button', { name: 'Try playing anyway' }).className).not.toMatch(
      /primary/,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Open in Raven' }))
    // Written out, so a change to the link's shape fails here as well as in core.
    expect(open.mock.calls).toEqual([
      ['raven://play?server=http%3A%2F%2Flocalhost%3A8484&media=7&at=0&next=8%2C9'],
    ])
  })

  it('opens an Unplayable title where its saved position left it', async () => {
    const open = opened()
    setBrowserSupport(() => false)
    usePlayerPrefs.setState({ opensInRavenPlayer: true })
    renderWithProviders({
      ui: (
        <Player
          media={mediaItem({ position: 600, duration: 7200 })}
          session={SINGLE}
          upNext={[]}
          played={[]}
          shuffledFrom={null}
          isFromStart={false}
          backTo="/libraries/2"
        />
      ),
    })
    await userEvent.click(await screen.findByRole('button', { name: 'Open in Raven' }))
    expect(open.mock.calls).toEqual([
      [playLinkFor({ origin: window.location.origin, mediaId: 7, at: 600, next: [] })],
    ])
  })

  it('opens a title played from the beginning at the start, past its saved position', async () => {
    const open = opened()
    setBrowserSupport(() => false)
    usePlayerPrefs.setState({ opensInRavenPlayer: true })
    renderWithProviders({
      ui: (
        <Player
          media={mediaItem({ position: 600, duration: 7200 })}
          session={SINGLE}
          upNext={[]}
          played={[]}
          shuffledFrom={null}
          isFromStart
          backTo="/libraries/2"
        />
      ),
    })
    await userEvent.click(await screen.findByRole('button', { name: 'Open in Raven' }))
    expect(open.mock.calls).toEqual([
      [playLinkFor({ origin: window.location.origin, mediaId: 7, at: 0, next: [] })],
    ])
  })

  it('pauses a playing title, then opens it at the whole second it reached', async () => {
    const order: string[] = []
    const open = opened()
    open.mockImplementation(() => {
      order.push('open')
    })
    usePlayerPrefs.setState({ opensInRavenPlayer: true })
    const { container } = renderWithProviders({
      ui: (
        <Player
          media={mediaItem({ container: 'mp4' })}
          session={QUEUE}
          upNext={[mediaItem({ id: 8 })]}
          played={[]}
          shuffledFrom={null}
          isFromStart={false}
          backTo="/libraries/2"
        />
      ),
    })
    const video = container.querySelector('video')
    if (!video) throw new Error('no video')
    spies.push(
      spyOn(video, 'pause').mockImplementation(() => {
        order.push('pause')
      }),
    )
    playingAt({ video, seconds: 42.7 })
    await userEvent.click(screen.getByRole('button', { name: /^Playback:/ }))
    const menu = await screen.findByRole('dialog', { name: 'Playback' })
    await userEvent.click(within(menu).getByRole('button', { name: 'Open in Raven' }))
    expect(order).toEqual(['pause', 'open'])
    expect(open.mock.calls).toEqual([
      [playLinkFor({ origin: window.location.origin, mediaId: 7, at: 42, next: [8] })],
    ])
  })

  it('hands over only the up next ids a link can carry, and no more of them than it holds', async () => {
    const open = opened()
    setBrowserSupport(() => false)
    usePlayerPrefs.setState({ opensInRavenPlayer: true })
    const playable = Array.from({ length: PLAY_LINK_MAX_NEXT + 5 }, (_, index) =>
      mediaItem({ id: index + 8 }),
    )
    const upNext = [mediaItem({ id: 0 }), mediaItem({ id: 1.5 }), ...playable]
    renderWithProviders({
      ui: (
        <Player
          media={mediaItem()}
          session={QUEUE}
          upNext={upNext}
          played={[]}
          shuffledFrom={null}
          isFromStart={false}
          backTo="/libraries/2"
        />
      ),
    })
    await userEvent.click(await screen.findByRole('button', { name: 'Open in Raven' }))
    const next = playable.slice(0, PLAY_LINK_MAX_NEXT).map(({ id }) => id)
    expect(open.mock.calls).toEqual([
      [playLinkFor({ origin: window.location.origin, mediaId: 7, at: 0, next })],
    ])
  })
})
