import { describe, expect, it } from 'bun:test'
import {
  FILMOGRAPHY_DEPARTMENTS,
  AUTH_HEADERS,
  FACT_PART_KINDS,
  ITEM_TYPES,
  PICTURE_RANGES,
  RESOLUTIONS,
  VIDEO_CODECS,
  codecLabel,
  movieFacts,
} from '@raven/core'
import { mediaItemFor } from '@raven/native/testing'

import { CARD_SHAPES, CARD_SUBJECTS } from '@/queries/cards'
import { ITEM_PAGE_COPY } from '@/queries/copy'
import { ART_PLACES, playablePage, seasonPage, showPage } from '@/queries/itemPage'
import { ROUTE_TARGETS } from '@/routes'
import { FILMS, NAS, SERIES } from '@/test/homeServer'
import {
  BUSBOYS,
  BUSBOYS_FILE,
  GOOD_NEWS_ABOUT_HELL,
  SEVERANCE,
  SEVERANCE_ONE,
  itemApi,
} from '@/test/itemServer'

const COOKIE = { [AUTH_HEADERS.cookie]: 'raven_unlock=u.1' }
const pictures = { api: itemApi(), headersFor: () => COOKIE }
// The libraries' names, as the page reads them.
const LIBRARY_NAMES = new Map([
  [FILMS.id, FILMS.name],
  [SERIES.id, SERIES.name],
])

const at = (path: string) => ({ uri: `${NAS.origin}${path}`, headers: COOKIE })

type MovieProps = { versions?: typeof BUSBOYS.versions }

const movie = ({ versions = [BUSBOYS_FILE] }: MovieProps = {}) =>
  playablePage({
    kind: ITEM_TYPES.movie,
    details: { ...BUSBOYS, versions },
    versions,
    everyFile: versions,
    libraryNames: LIBRARY_NAMES,
    primary: versions[0] ?? BUSBOYS_FILE,
    show: null,
    isShowPending: false,
    tracks: undefined,
    ...pictures,
  })

describe('playablePage', () => {
  it('heads a movie with its poster, backdrop, director and facts, and how much is left', () => {
    const { hero } = movie()
    expect(hero).toEqual({
      eyebrow: null,
      logo: null,
      home: null,
      title: 'Busboys',
      byline: null,
      directors: [
        {
          key: '1',
          name: 'Mark Kimball',
          target: {
            kind: ROUTE_TARGETS.person,
            personId: 1,
            department: FILMOGRAPHY_DEPARTMENTS.directing,
          },
        },
      ],
      rating: 'R',
      ratings: BUSBOYS.ratings,
      facts: movieFacts({ details: BUSBOYS, primary: BUSBOYS_FILE }),
      progress: null,
      spot: { fraction: 0.5, label: '50m left' },
      check: null,
      poster: { shape: CARD_SHAPES.poster, picture: at('/api/pictures/items/40/poster/p40') },
      backdrop: at('/api/pictures/items/40/backdrop/b40'),
      tagline: 'Every table has a story.',
      summary: 'Two busboys at a downtown steakhouse plan one last perfect shift.',
      notes: [],
    })
  })

  it('says nothing is left of a movie not started, or watched', () => {
    const fresh = { ...BUSBOYS_FILE, position: 0 }
    expect(movie({ versions: [fresh] }).hero.spot).toBeNull()
    const watched = { ...BUSBOYS_FILE, watched: true }
    expect(movie({ versions: [watched] }).hero.spot).toBeNull()
  })

  it('says what is left as the web does, in hours, minutes or seconds', () => {
    const duration = 6000
    const leftOf = (left: number) =>
      movie({ versions: [{ ...BUSBOYS_FILE, duration, position: duration - left }] }).hero.spot
        ?.label
    expect(leftOf(34 * 60)).toBe('34m left')
    expect(leftOf(72 * 60)).toBe('1h 12m left')
    expect(leftOf(20)).toBe('20s left')
  })

  it('lists the cast once a person, with their photo or initials, each opening their page', () => {
    const page = movie()
    expect(page.castTitle).toBe('Cast & Crew')
    expect(page.cast).toEqual([
      {
        key: '1',
        name: 'Mark Kimball',
        role: 'Rudy / Director',
        initials: 'MK',
        picture: at('/api/pictures/people/1/k1'),
        target: {
          kind: ROUTE_TARGETS.person,
          personId: 1,
          department: FILMOGRAPHY_DEPARTMENTS.acting,
        },
      },
      {
        key: '2',
        name: 'Ana Ortiz',
        role: 'Lena',
        initials: 'AO',
        picture: null,
        target: {
          kind: ROUTE_TARGETS.person,
          personId: 2,
          department: FILMOGRAPHY_DEPARTMENTS.acting,
        },
      },
    ])
  })

  it("lists the file's facts, and its versions only once there are two, each playing its own", () => {
    expect(movie().file.map(({ label }) => label)).toEqual([
      'Video',
      'Audio',
      'Container',
      'Bitrate',
      'Size',
    ])
    expect(movie().versions).toEqual([])
    const uhd = mediaItemFor({ ...BUSBOYS_FILE, id: 22, width: 3840, height: 2160, size: 4e10 })
    const rows = movie({ versions: [BUSBOYS_FILE, uhd] }).versions
    expect(rows.map(({ fileName, target }) => [fileName, target])).toEqual([
      ['Busboys (2026).mkv', { kind: ROUTE_TARGETS.play, mediaId: 20, at: 0 }],
      ['Busboys (2026).mkv', { kind: ROUTE_TARGETS.play, mediaId: 22, at: 0 }],
    ])
    expect(rows[1]!.chips).toEqual([
      { kind: FACT_PART_KINDS.resolution, text: RESOLUTIONS.uhd },
      { kind: FACT_PART_KINDS.codec, text: codecLabel(VIDEO_CODECS.hevc) },
    ])
    expect(rows[1]!.facts).toEqual(['40.0 GB'])
  })

  it('says where each version stopped, apart from the others', () => {
    const duration = 6000
    const fifth = { ...BUSBOYS_FILE, duration, position: duration / 5 }
    const half = mediaItemFor({ ...BUSBOYS_FILE, id: 22, duration, position: duration / 2 })
    const fresh = mediaItemFor({ ...BUSBOYS_FILE, id: 23, duration, position: 0 })
    const rows = movie({ versions: [fifth, half, fresh] }).versions
    expect(rows.map(({ progress }) => progress)).toEqual([
      { fraction: 0.2, label: '1h 20m left' },
      { fraction: 0.5, label: '50m left' },
      null,
    ])
  })

  it("marks the file's picture as chips, its other facts staying words", () => {
    const [video, audio] = movie().file
    expect(video).toEqual({
      label: 'Video',
      chips: [
        { kind: FACT_PART_KINDS.resolution, text: RESOLUTIONS.p1080 },
        { kind: FACT_PART_KINDS.codec, text: codecLabel(VIDEO_CODECS.hevc) },
      ],
      values: [],
    })
    expect(audio?.chips).toEqual([])
    expect(audio?.values.length).toBeGreaterThan(0)
  })

  it('lists every file of the item, in every library, each naming its library', () => {
    const uhd = mediaItemFor({
      ...BUSBOYS_FILE,
      id: 22,
      libraryId: SERIES.id,
      width: 3840,
      height: 2160,
      size: 4e10,
    })
    const rows = playablePage({
      kind: ITEM_TYPES.movie,
      details: { ...BUSBOYS, versions: [BUSBOYS_FILE, uhd] },
      versions: [BUSBOYS_FILE],
      everyFile: [BUSBOYS_FILE, uhd],
      libraryNames: LIBRARY_NAMES,
      primary: BUSBOYS_FILE,
      show: null,
      isShowPending: false,
      tracks: undefined,
      ...pictures,
    }).versions
    expect(rows.map(({ target }) => target)).toEqual([
      { kind: ROUTE_TARGETS.play, mediaId: BUSBOYS_FILE.id, at: 0 },
      { kind: ROUTE_TARGETS.play, mediaId: 22, at: 0 },
    ])
    expect(rows.map(({ facts }) => facts.at(-1))).toEqual([FILMS.name, SERIES.name])
  })

  it("heads an episode with its show and number, its still, and the show's backdrop once read", () => {
    const [primary] = GOOD_NEWS_ABOUT_HELL.versions
    if (primary === undefined) throw new Error('the episode has a file')
    type EpisodeProps = {
      show?: typeof SEVERANCE | null
      isShowPending?: boolean
    }

    const episode = ({ show = null, isShowPending = false }: EpisodeProps) =>
      playablePage({
        kind: ITEM_TYPES.episode,
        details: GOOD_NEWS_ABOUT_HELL,
        versions: [primary],
        everyFile: [primary],
        libraryNames: LIBRARY_NAMES,
        primary,
        show,
        isShowPending,
        tracks: undefined,
        ...pictures,
      })
    const { hero, castTitle } = episode({ isShowPending: true })
    expect(hero.eyebrow).toBe('Severance · S01 · E01')
    expect(hero.logo).toBeNull()
    expect(episode({ show: { ...SEVERANCE, logoVersion: 'l4' } }).hero).toMatchObject({
      eyebrow: 'S01 · E01',
      logo: { picture: at('/api/pictures/items/4/logo/l4'), place: ART_PLACES.over },
    })
    expect(hero.poster).toEqual({
      shape: CARD_SHAPES.wide,
      picture: at('/api/pictures/items/6/still/s6'),
    })
    expect(hero.backdrop).toBeNull()
    expect(castTitle).toBe('Guest stars & crew')
    expect(episode({ show: SEVERANCE }).hero.backdrop).toEqual(
      at('/api/pictures/items/4/backdrop/b4'),
    )
  })

  it("puts an episode's still behind it once its show is known to have no backdrop, or cannot be read", () => {
    const [primary] = GOOD_NEWS_ABOUT_HELL.versions
    if (primary === undefined) throw new Error('the episode has a file')
    const page = playablePage({
      kind: ITEM_TYPES.episode,
      details: GOOD_NEWS_ABOUT_HELL,
      versions: [primary],
      everyFile: [primary],
      libraryNames: LIBRARY_NAMES,
      primary,
      show: null,
      isShowPending: false,
      tracks: undefined,
      ...pictures,
    })
    expect(page.hero.backdrop).toEqual(at('/api/pictures/items/6/still/s6'))
  })
})

describe('showPage', () => {
  it('lists the seasons as posters, each opening its page', () => {
    const page = showPage({ details: SEVERANCE, libraryId: null, ...pictures })
    expect(page.hero.eyebrow).toBe('Show')
    expect(page.hero.logo).toBeNull()
    expect(
      showPage({ details: { ...SEVERANCE, logoVersion: 'l4' }, libraryId: null, ...pictures }).hero
        .logo,
    ).toEqual({ picture: at('/api/pictures/items/4/logo/l4'), place: ART_PLACES.title })
    expect(page.shelves).toEqual([
      {
        key: 'seasons',
        title: ITEM_PAGE_COPY.seasons,
        cards: [
          {
            key: 'season:5',
            title: 'Season 1',
            line: '2 episodes',
            shape: CARD_SHAPES.poster,
            picture: at('/api/pictures/items/5/poster/p5'),
            progress: 0,
            subject: { kind: CARD_SUBJECTS.item, itemId: 5 },
            check: null,
            target: { kind: ROUTE_TARGETS.item, itemId: 5, libraryId: null, fileId: null },
          },
          expect.objectContaining({ key: 'season:7', title: 'Season 2' }),
        ],
      },
    ])
    expect(page.episodes).toEqual([])
  })

  it('keeps its seasons in the library the show was opened from', () => {
    const [season] = showPage({ details: SEVERANCE, libraryId: 9, ...pictures }).shelves[0]!.cards
    expect(season?.target).toEqual({
      kind: ROUTE_TARGETS.item,
      itemId: 5,
      libraryId: 9,
      fileId: null,
    })
  })
})

describe('seasonPage', () => {
  it('lists the episodes in order, each opening its page in its library', () => {
    const page = seasonPage({
      season: SEVERANCE_ONE,
      show: SEVERANCE,
      libraryId: null,
      ...pictures,
    })
    expect(page.hero).toMatchObject({
      eyebrow: 'Severance',
      title: 'Season 1',
      facts: ['2022', '2 episodes'],
      progress: { fraction: 0, label: '0 of 2 watched' },
      backdrop: at('/api/pictures/items/4/backdrop/b4'),
    })
    expect(page.episodes.map(({ title, line, target }) => [title, line, target])).toEqual([
      [
        'E1 · Good News About Hell',
        expect.stringContaining('55m'),
        { kind: ROUTE_TARGETS.item, itemId: 6, libraryId: SERIES.id, fileId: null },
      ],
      [
        'E2 · Half Loop',
        expect.stringContaining('55m'),
        { kind: ROUTE_TARGETS.item, itemId: 8, libraryId: SERIES.id, fileId: null },
      ],
    ])
    expect(page.episodes[0]!.picture).toEqual(at('/api/pictures/items/6/still/s6'))
  })

  it("chips an episode's Dolby Vision profile 5, apart from its line", () => {
    const children = SEVERANCE_ONE.children.map((child) =>
      child.type === ITEM_TYPES.episode && child.primary !== null
        ? { ...child, primary: { ...child.primary, isDolbyVisionOnly: true } }
        : child,
    )
    const season = { ...SEVERANCE_ONE, children }
    const [first] = seasonPage({ season, show: SEVERANCE, libraryId: null, ...pictures }).episodes
    expect(first?.chips).toEqual([
      { kind: FACT_PART_KINDS.range, text: PICTURE_RANGES.dolbyVisionOnly },
    ])
    expect(first?.line).not.toContain(PICTURE_RANGES.dolbyVisionOnly)
  })

  it('keeps its episodes and its way back in the library it was opened from', () => {
    const page = seasonPage({ season: SEVERANCE_ONE, show: SEVERANCE, libraryId: 9, ...pictures })
    expect(page.episodes.map(({ target }) => target)).toEqual([
      { kind: ROUTE_TARGETS.item, itemId: 6, libraryId: 9, fileId: null },
      { kind: ROUTE_TARGETS.item, itemId: 8, libraryId: 9, fileId: null },
    ])
    expect(page.hero.home?.target).toEqual({
      kind: ROUTE_TARGETS.item,
      itemId: 4,
      libraryId: 9,
      fileId: null,
    })
  })

  it('waits for the show for its backdrop', () => {
    expect(
      seasonPage({ season: SEVERANCE_ONE, show: null, libraryId: null, ...pictures }).hero.backdrop,
    ).toBeNull()
  })
})
