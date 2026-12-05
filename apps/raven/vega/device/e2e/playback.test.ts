import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { episodeNumberTag, type MediaItem } from '@raven/core'
import { FIXTURE_SERVER } from '@raven/core/fixtureServer'

import { startAppium } from '@e2e/appium'
import { episodeMedia, fixture } from '@e2e/fixture'
import { byText, openSession, type Session } from '@e2e/session'
import { installApp, pressKey, REMOTE_KEYS } from '@e2e/vegaCli'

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

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

describe('Raven on Vega OS against the fixture', () => {
  let stopAppium = () => {}
  let session: Session
  let episode: MediaItem

  beforeAll(async () => {
    // A run left part way leaves the episode in progress, which would pass the playback check.
    episode = await episodeMedia({ title: EPISODE })
    await fixture.saveProgress({ id: episode.id, position: 0, audio: null })
    await installApp()
    stopAppium = await startAppium()
    session = await openSession()
  })

  afterAll(async () => {
    await session.deleteSession().catch(() => undefined)
    stopAppium()
  })

  const find = (text: string) => session.$(byText(text))

  const waitFor = async (text: string) => {
    const element = await find(text)
    await element.waitForExist({ timeout: SCREEN_MS })
    return element
  }

  /**
   * Moves down Home's shelves until `text` is on screen, as the remote scrolls them. Vega's page
   * source lists only what is on screen, so a shelf further down is not found until it is.
   */
  const downTo = async (text: string): Promise<void> => {
    const presses = Array.from({ length: SHELF_PRESSES }, (_, index) => index)
    await presses.reduce<Promise<void>>(async (before) => {
      await before
      if (await (await find(text)).isExisting()) return
      await pressKey({ key: REMOTE_KEYS.down })
    }, Promise.resolve())
  }

  it("shows Home with the fixture's films first", async () => {
    expect(await (await waitFor(FIXTURE_SERVER.movie.library)).isExisting()).toBe(true)
  })

  /**
   * The series' card on its shelf: Continue watching may show the same name higher up, for an
   * episode a run before this one left part way.
   */
  const seriesCard = async () => {
    const shelfTop = (await (await waitFor(FIXTURE_SERVER.show.library)).getLocation()).y
    const cards = await session.$$(byText(FIXTURE_SERVER.show.title)).getElements()
    const placed = await Promise.all(
      [...cards].map(async (card) => ({ card, top: (await card.getLocation()).y })),
    )
    const below = placed.find(({ top }) => top > shelfTop)
    if (below === undefined) throw new Error('The series has no card on its shelf')
    return below.card
  }

  it('reaches the series with the remote and plays an episode as it is', async () => {
    await downTo(FIXTURE_SERVER.show.library)
    await pressKey({ key: REMOTE_KEYS.down })
    await (await seriesCard()).click()
    await (await waitFor(SEASON)).click()
    await (await waitFor(EPISODE_LABEL)).click()
    await sleep(PLAY_MS)
    const { inProgress } = await fixture.getHome()
    const played = inProgress.find(({ media }) => media.id === episode.id)
    expect(played?.media.position ?? 0).toBeGreaterThan(0)
  })
})
