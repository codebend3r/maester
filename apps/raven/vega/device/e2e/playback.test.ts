import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { episodeNumberTag, type ItemDetails, type MediaItem } from '@raven/core'
import { FIXTURE_SERVER } from '@raven/core/fixtureServer'

import { VEGA_COPY } from '@/copy'
import { PROGRESS_EVERY_MS } from '@/player/remote'
import { startAppium } from '@e2e/appium'
import { clearSpot, episodeMedia, fixture, movieMedia, savedSpot } from '@e2e/fixture'
import { byFocusedLabel, byLabel, byText, openSession, type Session } from '@e2e/session'
import { installApp, pressKey, REMOTE_KEYS, stopApp } from '@e2e/vegaCli'
import { sleep, until } from '@e2e/wait'

// How long a screen has to show what it waits for: a cold start on the virtual device is slow.
const SCREEN_MS = 60_000

// How long the episode plays before the server is asked where it got to.
const PLAY_MS = 15_000

// How many presses of Down at most reach the series' shelf, below the films and the music.
const SHELF_PRESSES = 8

// The second episode is the fixture's MP4 with H.264 and AAC, which the Vega Virtual Device plays.
const EPISODE = FIXTURE_SERVER.show.episodes[1]

const EPISODE_LABEL = `${episodeNumberTag(2)} · ${EPISODE}`

const SEASON = 'Season 1'

// Where the film is said to have stopped, well inside its minute, for its page to offer Resume.
const FILM_SPOT_S = 20

// How far Left and Right move the video, as the player's remote table has it.
const SKIP_S = 10

// How long a pause or a leave has to reach the server: the player saves the spot as it happens.
const SAVE_MS = 2_000

// How long the player's ten-second save has to come round and reach the server.
const NEXT_SAVE_MS = PROGRESS_EVERY_MS + 5_000

// How long the episode plays again from Continue watching before it is paused.
const RESUME_PLAY_MS = 6_000

type CardOnProps = { shelf: string; title: string }

type SpotUntilProps = { isDone: (spot: number) => boolean }

describe('Raven on Vega OS against the fixture', () => {
  let stopAppium = () => {}
  let session: Session
  let episode: MediaItem
  let movie: MediaItem
  let film: ItemDetails
  // Where the episode was paused, which leaving the player and resuming it are measured against.
  let pausedAt = 0

  // Takes the episode's and the film's saved spots away, as the fixture began.
  const clearSpots = async (): Promise<void> => {
    await Promise.all([clearSpot({ id: episode.id }), clearSpot({ id: movie.id })])
  }

  beforeAll(async () => {
    episode = await episodeMedia({ title: EPISODE })
    movie = await movieMedia()
    if (movie.item === null) throw new Error("The fixture's film is matched to no title")
    film = await fixture.getItem(movie.item.id)
    // A run left part way leaves a video in progress, which would pass the playback checks.
    await stopApp()
    await clearSpots()
    await installApp()
    stopAppium = await startAppium()
    session = await openSession()
  })

  afterAll(async () => {
    await session.deleteSession().catch(() => undefined)
    stopAppium()
    // The player saves once more as it closes; the spots go after that, as the fixture began.
    await sleep(SAVE_MS)
    await clearSpots()
  })

  const find = (text: string) => session.$(byText(text))

  const waitForSelector = async (selector: string) => {
    const element = await session.$(selector)
    await element.waitForExist({ timeout: SCREEN_MS })
    return element
  }

  const waitFor = (text: string) => waitForSelector(byText(text))

  // The card or button labelled `label`, once the remote is on it.
  const waitForFocusOn = (label: string) => waitForSelector(byFocusedLabel(label))

  const isShowing = async (text: string): Promise<boolean> => (await find(text)).isExisting()

  const waitUntilGone = async (text: string): Promise<void> => {
    await (await find(text)).waitForExist({ timeout: SCREEN_MS, reverse: true })
  }

  const topOf = async (text: string): Promise<number> =>
    (await (await waitFor(text)).getLocation()).y

  /**
   * Moves down Home's shelves until `text` is on screen, as the remote scrolls them. Vega's page
   * source lists only what is on screen, so a shelf further down is not found until it is.
   */
  const downTo = async (text: string): Promise<void> => {
    const presses = Array.from({ length: SHELF_PRESSES }, (_, index) => index)
    await presses.reduce<Promise<void>>(async (before) => {
      await before
      if (await isShowing(text)) return
      await pressKey({ key: REMOTE_KEYS.down })
    }, Promise.resolve())
  }

  /**
   * The title's card on the shelf called `shelf`, the first one under the shelf's name: Continue
   * watching may show the same title higher up than its library's shelf does.
   */
  const cardOn = async ({ shelf, title }: CardOnProps) => {
    const shelfTop = await topOf(shelf)
    const cards = await session.$$(byLabel(title)).getElements()
    const placed = await Promise.all(
      [...cards].map(async (card) => ({ card, top: (await card.getLocation()).y })),
    )
    const below = placed
      .filter(({ top }) => top > shelfTop)
      .toSorted((one, other) => one.top - other.top)
      .at(0)
    if (below === undefined) throw new Error(`${title} has no card on ${shelf}`)
    return below
  }

  /**
   * Whether Continue watching holds the title's card, above the films' shelf, with the remote on
   * it: the shelf's first card takes the focus when Home opens.
   */
  const isFirstInProgress = async (title: string): Promise<boolean> => {
    await waitFor(VEGA_COPY.continueWatching)
    await waitForFocusOn(title)
    const { top } = await cardOn({ shelf: VEGA_COPY.continueWatching, title })
    return top < (await topOf(FIXTURE_SERVER.movie.library))
  }

  // The player draws only the video: no page's words, and no word that the video failed.
  const isPlayerClear = async (): Promise<boolean> => {
    const words = [EPISODE_LABEL, VEGA_COPY.playbackFailed, VEGA_COPY.noWayToPlay, VEGA_COPY.failed]
    const shown = await Promise.all(words.map(isShowing))
    return !shown.some(Boolean)
  }

  const episodeSpot = (): Promise<number> => savedSpot({ id: episode.id })

  // The episode's saved spot once `isDone` takes it, or the last one read when the next save is overdue.
  const episodeSpotUntil = ({ isDone }: SpotUntilProps): Promise<number> =>
    until({ read: episodeSpot, isDone, timeoutMs: NEXT_SAVE_MS })

  /**
   * Pauses the playing episode and answers where: the player saves the spot as it pauses, past
   * the last one its ten-second save sent, and a save sent just before the press is let land.
   */
  const pauseEpisode = async (): Promise<number> => {
    const before = await episodeSpot()
    await pressKey({ key: REMOTE_KEYS.playPause })
    await episodeSpotUntil({ isDone: (spot) => spot > before })
    await sleep(SAVE_MS)
    return episodeSpot()
  }

  it("shows Home with the fixture's films first", async () => {
    expect(await (await waitFor(FIXTURE_SERVER.movie.library)).isExisting()).toBe(true)
  })

  it("opens the film's page from its card, with its facts and Play under the remote", async () => {
    await waitForFocusOn(FIXTURE_SERVER.movie.title)
    await pressKey({ key: REMOTE_KEYS.select })
    expect(await (await waitFor(film.summary ?? '')).isExisting()).toBe(true)
    expect(await isShowing(String(film.year))).toBe(true)
    expect(await (await waitForFocusOn(VEGA_COPY.play)).isExisting()).toBe(true)
    expect(await (await session.$(byLabel(VEGA_COPY.resume))).isExisting()).toBe(false)
  })

  it("goes Back from the film's page to Home, with the remote on the film's card", async () => {
    await pressKey({ key: REMOTE_KEYS.back })
    await waitFor(FIXTURE_SERVER.movie.library)
    expect(await (await waitForFocusOn(FIXTURE_SERVER.movie.title)).isExisting()).toBe(true)
    expect(await isShowing(film.summary ?? '')).toBe(false)
  })

  it('offers Resume and lists the film under Continue watching while it has a saved spot', async () => {
    // The virtual device cannot play the film's AC-3, so the server is told where it stopped.
    await fixture.saveProgress({ id: movie.id, position: FILM_SPOT_S, audio: null })
    try {
      await pressKey({ key: REMOTE_KEYS.select })
      expect(await (await waitForFocusOn(VEGA_COPY.resume)).isExisting()).toBe(true)
      expect(await (await session.$(byLabel(VEGA_COPY.play))).isExisting()).toBe(false)
      await pressKey({ key: REMOTE_KEYS.back })
      expect(await isFirstInProgress(FIXTURE_SERVER.movie.title)).toBe(true)
    } finally {
      await clearSpot({ id: movie.id })
    }
    // Down leaves Continue watching's card, which would play the film, for the one on its shelf.
    await pressKey({ key: REMOTE_KEYS.down })
    await pressKey({ key: REMOTE_KEYS.select })
    expect(await (await waitForFocusOn(VEGA_COPY.play)).isExisting()).toBe(true)
    await pressKey({ key: REMOTE_KEYS.back })
    await waitUntilGone(VEGA_COPY.continueWatching)
    expect(await (await waitForFocusOn(FIXTURE_SERVER.movie.title)).isExisting()).toBe(true)
  })

  it('reaches the series with the remote and plays an episode as it is', async () => {
    await downTo(FIXTURE_SERVER.show.library)
    await pressKey({ key: REMOTE_KEYS.down })
    const series = { shelf: FIXTURE_SERVER.show.library, title: FIXTURE_SERVER.show.title }
    await (await cardOn(series)).card.click()
    await (await waitFor(SEASON)).click()
    await (await waitFor(EPISODE_LABEL)).click()
    await sleep(PLAY_MS)
    expect(await isPlayerClear()).toBe(true)
    expect(await episodeSpot()).toBeGreaterThan(0)
  })

  it('pauses on Play/Pause, holds the spot, and plays on from it on Select', async () => {
    const paused = await pauseEpisode()
    expect(paused).toBeGreaterThan(0)
    // While it played, the ten-second save would have moved the spot on by now.
    await sleep(NEXT_SAVE_MS)
    expect(await episodeSpot()).toBe(paused)
    await pressKey({ key: REMOTE_KEYS.select })
    const playing = await episodeSpotUntil({ isDone: (spot) => spot > paused })
    expect(playing).toBeGreaterThan(paused)
    expect(await isPlayerClear()).toBe(true)
  })

  it('skips ten seconds forward on Right and ten back on Left', async () => {
    pausedAt = await pauseEpisode()
    await pressKey({ key: REMOTE_KEYS.right })
    const ahead = await episodeSpotUntil({ isDone: (spot) => spot > pausedAt })
    expect(ahead).toBeCloseTo(pausedAt + SKIP_S, 0)
    await pressKey({ key: REMOTE_KEYS.left })
    const back = await episodeSpotUntil({ isDone: (spot) => spot < ahead })
    expect(back).toBeCloseTo(pausedAt, 0)
    expect(await isPlayerClear()).toBe(true)
  })

  it("leaves the player on Back for the season's page it was opened from, the spot kept", async () => {
    await pressKey({ key: REMOTE_KEYS.back })
    expect(await (await waitFor(EPISODE_LABEL)).isExisting()).toBe(true)
    expect(await isShowing(SEASON)).toBe(true)
    await sleep(SAVE_MS)
    expect(await episodeSpot()).toBeCloseTo(pausedAt, 0)
  })

  it('lists the series under Continue watching and plays the episode on from its spot', async () => {
    await pressKey({ key: REMOTE_KEYS.back })
    await waitForFocusOn(SEASON)
    await pressKey({ key: REMOTE_KEYS.back })
    expect(await isFirstInProgress(FIXTURE_SERVER.show.title)).toBe(true)
    await pressKey({ key: REMOTE_KEYS.select })
    await waitUntilGone(VEGA_COPY.continueWatching)
    await sleep(RESUME_PLAY_MS)
    expect(await isPlayerClear()).toBe(true)
    // From the top it would have stopped short of the spot; resumed, it stops past it.
    const resumed = await pauseEpisode()
    expect(resumed).toBeGreaterThan(pausedAt)
    expect(resumed).toBeLessThan(pausedAt + SKIP_S + RESUME_PLAY_MS / 1000)
    await pressKey({ key: REMOTE_KEYS.back })
    expect(await isFirstInProgress(FIXTURE_SERVER.show.title)).toBe(true)
  })
})
