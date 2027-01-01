import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import {
  episodeNumberTag,
  FILMOGRAPHY_DEPARTMENTS,
  ITEM_TYPES,
  type ItemDetails,
  type MediaItem,
  PEOPLE_SEARCH_COPY,
  PERSON_COPY,
  primaryVersion,
  progressOf,
  RATING_KINDS,
  RATING_SOURCES,
  type Rating,
  REQUESTS_COPY,
  STREAMING_COPY,
  steppedUserRating,
  UPCOMING_SHELVES,
  VIDEO_QUALITIES,
  WATCH_TARGET_KINDS,
} from '@raven/core'
import { FIXTURE_SERVER } from '@raven/core/fixtureServer'
import { RATING_PANEL_SHARED_COPY, WATCHED_VALUES } from '@raven/ui/itemStatus'
import {
  SETTING_CHOICES,
  SETTING_ROWS,
  SETTINGS_NAV_COPY,
  SETTINGS_SECTIONS,
} from '@raven/ui/settings'

import { VEGA_COPY } from '@/copy'
import { NUDGES, sheetStartOf } from '@/item/ratingSheet'
import { scoreCellsOf, stripScoresOf } from '@/item/scoreCells'
import { STATUS_CELL_KINDS, type StatusCellKind, statusCellsOf } from '@/item/statusCells'
import { progressIn, timeLeftIn } from '@/item/underWay'
import { PROGRESS_EVERY_MS } from '@/player/remote'
import { startAppium } from '@e2e/appium'
import { clearSpot, episodeMedia, fixture, movieMedia, savedSpot } from '@e2e/fixture'
import {
  byFocusedField,
  byFocusedLabel,
  byLabel,
  byText,
  openSession,
  type Session,
} from '@e2e/session'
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

// Requests' movie shelf, its heading on Discover, and the last of its titles, which only its second page holds.
const MOVIE_SHELF = REQUESTS_COPY.shelves[UPCOMING_SHELVES.movies]
const { upcoming, upcomingMore } = FIXTURE_SERVER
const LAST_MOVIE = `${upcomingMore.title} ${upcomingMore.count}`

// The scores of the movie that is out already, which the fixture holds out of 100 and the server sends out of 10.
const OUT_RATINGS: readonly Rating[] = Object.values(RATING_SOURCES).map((source) => ({
  source,
  kind: RATING_KINDS.audience,
  value: upcoming.out.scores[source] / 10,
  votes: null,
}))

// How many presses of Down at most reach the shelf's last row from its first, the next page read on the way.
const ROW_PRESSES = 8

// How long the next page has to come and be drawn before Down is pressed again.
const PAGE_MS = 1_500

// How many presses of Left or Right at most cross the status panel's cells.
const MARK_PRESSES = 3

type CardOnProps = { shelf: string; title: string }

type SpotUntilProps = { isDone: (spot: number) => boolean }

type MarkSaidProps = { kind: StatusCellKind; item: ItemDetails }

type AcrossToProps = { label: string; key: (typeof REMOTE_KEYS)[keyof typeof REMOTE_KEYS] }

// The time left beside Resume and the progress line's description, as a page under way showed them.
type UnderWayWords = { timeLeft: string; line: string }

type FlipProps = { kind: StatusCellKind; isDone: (item: ItemDetails) => boolean }

// What a status cell says for the title as the server has it, which Vega lists as its description.
const markSaid = ({ kind, item }: MarkSaidProps): string => {
  const cell = statusCellsOf({ item, binge: undefined }).find((each) => each.kind === kind)
  if (cell === undefined) throw new Error(`The title has no ${kind} cell`)
  return cell.said
}

// The file a title's page plays, whose marks its Watched and Favourite cells show.
const fileOf = (item: ItemDetails): MediaItem => {
  const media = primaryVersion(item.versions)
  if (media === undefined) throw new Error(`${item.title} has no file`)
  return media
}

// The progress line's description on a title's picture; null for a title not under way.
const progressLineOf = (item: ItemDetails): string | null => {
  const progress = progressIn(fileOf(item))
  return progress === null ? null : VEGA_COPY.marks.underWaySaid(Math.round(progress * 100))
}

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

  const isLabelled = async (label: string): Promise<boolean> =>
    (await session.$(byLabel(label))).isExisting()

  const isFocusOn = async (label: string): Promise<boolean> =>
    (await session.$(byFocusedLabel(label))).isExisting()

  // The film's page as the server has it now.
  const filmNow = (): Promise<ItemDetails> => fixture.getItem(film.id)

  // Presses `key` until the remote is on the control labelled `label`, or a panel's worth of presses is spent.
  const acrossTo = async ({ label, key }: AcrossToProps): Promise<void> => {
    const presses = Array.from({ length: MARK_PRESSES }, (_, index) => index)
    await presses.reduce<Promise<void>>(async (before) => {
      await before
      if (await isFocusOn(label)) return
      await pressKey({ key })
    }, Promise.resolve())
  }

  /**
   * Moves the remote along the status panel to the cell that says `label`: left to the panel's
   * first cell unless the cell is met on the way, then right to it.
   */
  const toMark = async (label: string) => {
    await acrossTo({ label, key: REMOTE_KEYS.left })
    await acrossTo({ label, key: REMOTE_KEYS.right })
    return waitForFocusOn(label)
  }

  /**
   * Presses Select on the cell under the remote, waits for the server to hold the change, and
   * answers what the cell then says once the page shows it, the remote still on the cell.
   */
  const flip = async ({ kind, isDone }: FlipProps): Promise<string> => {
    await pressKey({ key: REMOTE_KEYS.select })
    const item = await until({ read: filmNow, isDone, timeoutMs: SCREEN_MS })
    const said = markSaid({ kind, item })
    await waitForFocusOn(said)
    return said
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

    // The two panels: every score the film has, and each of the viewer's marks, by what it says.
    const scores = scoreCellsOf(film)
    const marks = statusCellsOf({ item: film, binge: undefined })
    expect(await isLabelled(RATING_PANEL_SHARED_COPY.ratings)).toBe(scores.length > 0)
    expect(await Promise.all(scores.map(({ said }) => isLabelled(said)))).toEqual(
      scores.map(() => true),
    )
    expect(await isLabelled(VEGA_COPY.marks.yours)).toBe(true)
    expect(await Promise.all(marks.map(({ said }) => isLabelled(said)))).toEqual(
      marks.map(() => true),
    )

    // The marks are one press up from Play. Select on Watched says Yes, and No again.
    const file = fileOf(film)
    const watched = markSaid({ kind: STATUS_CELL_KINDS.watched, item: film })
    await pressKey({ key: REMOTE_KEYS.up })
    try {
      await toMark(watched)
      const marked = await flip({
        kind: STATUS_CELL_KINDS.watched,
        isDone: (item) => fileOf(item).watched !== file.watched,
      })
      expect(marked).not.toBe(watched)
      expect(marked).toContain(WATCHED_VALUES.single.watched)
      const unmarked = await flip({
        kind: STATUS_CELL_KINDS.watched,
        isDone: (item) => fileOf(item).watched === file.watched,
      })
      expect(unmarked).toBe(watched)
    } finally {
      await fixture.setWatched({
        watched: file.watched,
        targets: [{ kind: WATCH_TARGET_KINDS.media, id: file.id }],
      })
    }

    // Select on Favourite turns it on, and off again.
    const favourite = markSaid({ kind: STATUS_CELL_KINDS.favourite, item: film })
    try {
      await toMark(favourite)
      const liked = await flip({
        kind: STATUS_CELL_KINDS.favourite,
        isDone: (item) => fileOf(item).favourite !== file.favourite,
      })
      expect(liked).not.toBe(favourite)
      expect(liked).toContain(VEGA_COPY.marks.selectToUnfavourite)
      const unliked = await flip({
        kind: STATUS_CELL_KINDS.favourite,
        isDone: (item) => fileOf(item).favourite === file.favourite,
      })
      expect(unliked).toBe(favourite)
    } finally {
      await fixture.setFavourite({ id: file.id, favourite: file.favourite })
    }

    // The rating sheet: Back closes it with nothing changed, Right and Select save one more, Remove takes it back.
    const rating = film.userRating
    const rate = markSaid({ kind: STATUS_CELL_KINDS.rating, item: film })
    const start = sheetStartOf(rating)
    const raised = steppedUserRating({ rating: start, by: NUDGES.higher })
    const { ratingSheet: sheet } = VEGA_COPY
    try {
      await toMark(rate)
      await pressKey({ key: REMOTE_KEYS.select })
      await waitForFocusOn(sheet.stepperSaid(start))
      await pressKey({ key: REMOTE_KEYS.back })
      expect(await (await waitForFocusOn(rate)).isExisting()).toBe(true)
      expect(await isShowing(film.summary ?? '')).toBe(true)
      expect((await filmNow()).userRating).toBe(rating)

      await pressKey({ key: REMOTE_KEYS.select })
      await waitForFocusOn(sheet.stepperSaid(start))
      await pressKey({ key: REMOTE_KEYS.right })
      await waitForFocusOn(sheet.stepperSaid(raised))
      const rated = await flip({
        kind: STATUS_CELL_KINDS.rating,
        isDone: (item) => item.userRating === raised,
      })
      expect(rated).toBe(
        markSaid({ kind: STATUS_CELL_KINDS.rating, item: { ...film, userRating: raised } }),
      )

      await pressKey({ key: REMOTE_KEYS.select })
      await waitForFocusOn(sheet.stepperSaid(raised))
      await pressKey({ key: REMOTE_KEYS.down })
      await waitForFocusOn(sheet.save)
      await pressKey({ key: REMOTE_KEYS.right })
      await waitForFocusOn(sheet.remove)
      const removed = await flip({
        kind: STATUS_CELL_KINDS.rating,
        isDone: (item) => item.userRating === null,
      })
      expect(removed).toBe(
        markSaid({ kind: STATUS_CELL_KINDS.rating, item: { ...film, userRating: null } }),
      )
    } finally {
      await fixture.setItemRating({ id: film.id, rating })
    }

    await pressKey({ key: REMOTE_KEYS.down })
    expect(await (await waitForFocusOn(VEGA_COPY.play)).isExisting()).toBe(true)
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
    // What the page said of the film while it was under way, to look for once its spot is cleared.
    let wasUnderWay: UnderWayWords | null = null
    try {
      await pressKey({ key: REMOTE_KEYS.select })
      expect(await (await waitForFocusOn(VEGA_COPY.resume)).isExisting()).toBe(true)
      expect(await (await session.$(byLabel(VEGA_COPY.play))).isExisting()).toBe(false)
      // Under way: Watched says how far, the time left stands beside Resume, and the poster wears its line.
      const stopped = await filmNow()
      const file = fileOf(stopped)
      const underWay = markSaid({ kind: STATUS_CELL_KINDS.watched, item: stopped })
      const timeLeft = timeLeftIn(file)
      const line = progressLineOf(stopped)
      if (timeLeft === null || line === null)
        throw new Error('The server has the film not under way')
      wasUnderWay = { timeLeft, line }
      expect(underWay).toContain(VEGA_COPY.marks.percent(Math.round(progressOf(file) * 100)))
      expect(await isLabelled(underWay)).toBe(true)
      expect(await isShowing(timeLeft)).toBe(true)
      expect(await isLabelled(line)).toBe(true)
      await pressKey({ key: REMOTE_KEYS.back })
      expect(await isFirstInProgress(FIXTURE_SERVER.movie.title)).toBe(true)
    } finally {
      await clearSpot({ id: movie.id })
    }
    // Down leaves Continue watching's card, which would play the film, for the one on its shelf.
    await pressKey({ key: REMOTE_KEYS.down })
    await pressKey({ key: REMOTE_KEYS.select })
    expect(await (await waitForFocusOn(VEGA_COPY.play)).isExisting()).toBe(true)
    // The spot cleared, all three are gone: Watched says what it did before, with no time left and no line.
    expect(await isLabelled(markSaid({ kind: STATUS_CELL_KINDS.watched, item: film }))).toBe(true)
    if (wasUnderWay === null) throw new Error("The film's page was not read while under way")
    expect(await isShowing(wasUnderWay.timeLeft)).toBe(false)
    expect(await isLabelled(wasUnderWay.line)).toBe(false)
    await pressKey({ key: REMOTE_KEYS.back })
    await waitUntilGone(VEGA_COPY.continueWatching)
    expect(await (await waitForFocusOn(FIXTURE_SERVER.movie.title)).isExisting()).toBe(true)
  })

  it("finds the film by its director's name, opens their page, and comes back to the search", async () => {
    const { director } = FIXTURE_SERVER.people
    const directed = PEOPLE_SEARCH_COPY.shelves[FILMOGRAPHY_DEPARTMENTS.directing](director)
    await pressKey({ key: REMOTE_KEYS.up })
    await waitForFocusOn(VEGA_COPY.search.title)
    await pressKey({ key: REMOTE_KEYS.select })
    const box = await waitForSelector(byFocusedField(VEGA_COPY.search.label))
    await box.setValue(director)
    expect(await (await waitFor(PEOPLE_SEARCH_COPY.title)).isExisting()).toBe(true)
    // Down past the people is the shelf, whose name opens their page, where the film stands under Directing with the remote on it.
    const seeAll = `${PEOPLE_SEARCH_COPY.seeAll}: ${directed}`
    await acrossTo({ label: seeAll, key: REMOTE_KEYS.down })
    await waitForFocusOn(seeAll)
    expect(await isShowing(directed)).toBe(true)
    await pressKey({ key: REMOTE_KEYS.select })
    await waitFor(PERSON_COPY.groups.directing)
    await waitForFocusOn(FIXTURE_SERVER.movie.title)
    await pressKey({ key: REMOTE_KEYS.back })
    expect(await (await waitForFocusOn(FIXTURE_SERVER.movie.title)).isExisting()).toBe(true)
    expect(await isShowing(directed)).toBe(true)
    await pressKey({ key: REMOTE_KEYS.back })
    await waitForFocusOn(FIXTURE_SERVER.movie.title)
  })

  it('keeps who is streaming to the owner: a TV with no one signed in names no Streams', async () => {
    // Up from the first shelf is the row of places, where the owner's Streams would stand.
    await pressKey({ key: REMOTE_KEYS.up })
    await waitForFocusOn(VEGA_COPY.search.title)
    await pressKey({ key: REMOTE_KEYS.right })
    expect(await (await waitForFocusOn(REQUESTS_COPY.title)).isExisting()).toBe(true)
    expect(await isLabelled(STREAMING_COPY.title)).toBe(false)
  })

  it("opens Settings on this TV's playback, where a row changes as it is pressed, and Back is Home", async () => {
    const { said } = VEGA_COPY.settings
    const { on, off } = VEGA_COPY.marks
    const highest = SETTING_CHOICES.videoQuality[VIDEO_QUALITIES.highest].label
    const quality = said({ label: SETTING_ROWS.quality.video, value: highest })
    const autoplay = (value: string) => said({ label: SETTING_ROWS.upNext.autoplay, value })

    await pressKey({ key: REMOTE_KEYS.right })
    await waitForFocusOn(SETTINGS_NAV_COPY.title)
    await pressKey({ key: REMOTE_KEYS.select })
    // With no one signed in there is no account to show, so the first section is the TV's own.
    await waitForFocusOn(SETTINGS_NAV_COPY.sections[SETTINGS_SECTIONS.playback])
    expect(await isLabelled(SETTINGS_NAV_COPY.sections[SETTINGS_SECTIONS.streaming])).toBe(false)

    // The drawer opens with the remote on the quality in use, and Back closes it alone.
    await pressKey({ key: REMOTE_KEYS.right })
    await acrossTo({ label: quality, key: REMOTE_KEYS.up })
    await waitForFocusOn(quality)
    await pressKey({ key: REMOTE_KEYS.select })
    await waitForFocusOn(highest)
    await pressKey({ key: REMOTE_KEYS.back })
    await waitForFocusOn(quality)

    await acrossTo({ label: autoplay(on), key: REMOTE_KEYS.down })
    await waitForFocusOn(autoplay(on))
    await pressKey({ key: REMOTE_KEYS.select })
    expect(await (await waitForFocusOn(autoplay(off))).isExisting()).toBe(true)
    await pressKey({ key: REMOTE_KEYS.select })
    await waitForFocusOn(autoplay(on))

    await pressKey({ key: REMOTE_KEYS.back })
    expect(await (await waitForFocusOn(FIXTURE_SERVER.movie.title)).isExisting()).toBe(true)
    // Back along the row of places to Requests, which the next test opens.
    await pressKey({ key: REMOTE_KEYS.up })
    await waitForFocusOn(VEGA_COPY.search.title)
    await pressKey({ key: REMOTE_KEYS.right })
    await waitForFocusOn(REQUESTS_COPY.title)
  })

  it("opens a Requests section on its own page, reads more on the way down, and comes back to the title's card", async () => {
    await pressKey({ key: REMOTE_KEYS.select })
    const heading = REQUESTS_COPY.shelfPage.open(MOVIE_SHELF)
    await waitForSelector(byLabel(heading))
    await acrossTo({ label: heading, key: REMOTE_KEYS.down })
    await waitForFocusOn(heading)
    await pressKey({ key: REMOTE_KEYS.select })
    expect(
      await (await waitFor(REQUESTS_COPY.shelfPage.intros[UPCOMING_SHELVES.movies])).isExisting(),
    ).toBe(true)
    // The held title is first, wears the check, and has the remote as the page opens.
    const held = `${upcoming.held.title}, ${REQUESTS_COPY.request.requested}`
    expect(await (await waitForFocusOn(held)).isExisting()).toBe(true)

    // The movie that is out wears its four scores under its poster, and shows them in the panel on its own page.
    const strip = stripScoresOf(OUT_RATINGS)
    expect(await Promise.all(strip.map(({ said }) => isLabelled(said)))).toEqual(
      strip.map(() => true),
    )
    await pressKey({ key: REMOTE_KEYS.right })
    await waitForFocusOn(upcoming.open.title)
    await pressKey({ key: REMOTE_KEYS.right })
    await waitForFocusOn(upcoming.out.title)
    await pressKey({ key: REMOTE_KEYS.select })
    await waitFor(REQUESTS_COPY.request.request)
    const cells = scoreCellsOf({ type: ITEM_TYPES.movie, ratings: [...OUT_RATINGS] })
    expect(await Promise.all(cells.map(({ said }) => isLabelled(said)))).toEqual(
      cells.map(() => true),
    )
    await pressKey({ key: REMOTE_KEYS.back })
    await waitForFocusOn(upcoming.out.title)
    await pressKey({ key: REMOTE_KEYS.left })
    await waitForFocusOn(upcoming.open.title)
    await pressKey({ key: REMOTE_KEYS.left })
    await waitForFocusOn(held)

    // The first page holds twenty titles: the last of them all is there only once the second came.
    const presses = Array.from({ length: ROW_PRESSES }, (_, index) => index)
    await presses.reduce<Promise<void>>(async (before) => {
      await before
      if (await isLabelled(LAST_MOVIE)) return
      await pressKey({ key: REMOTE_KEYS.down })
      await sleep(PAGE_MS)
    }, Promise.resolve())
    const last = await waitForSelector(byLabel(LAST_MOVIE))

    await last.click()
    await waitFor(REQUESTS_COPY.request.request)
    await pressKey({ key: REMOTE_KEYS.back })
    expect(await (await waitForFocusOn(LAST_MOVIE)).isExisting()).toBe(true)

    await pressKey({ key: REMOTE_KEYS.back })
    await waitForSelector(byLabel(heading))
    await pressKey({ key: REMOTE_KEYS.back })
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
