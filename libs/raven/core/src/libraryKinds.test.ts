import { describe, expect, it } from 'bun:test'
import { TIER_SETS } from '@/candidateTiers'
import { library } from '@/test/fixtures'
import { LIBRARY_KINDS, type LibrarySettings, isLibraryKind } from '@/contract'
import {
  AUDIO_KINDS,
  coherentSettings,
  DEFAULT_LIBRARY_SETTINGS,
  defaultLibrarySettings,
  extensionsFor,
  firstTierFor,
  groupingsFor,
  KIND_RULES,
  libraryIconOf,
  listsShows,
  MATCH_SOURCES,
  MATCHED_KINDS,
  matchesAlike,
  matchTypeFor,
  openingSettings,
  sortsFor,
  tiersFor,
  viewsFor,
  withLibraryKind,
  isMusicLibrary,
} from '@/libraryKinds'

describe('defaultLibrarySettings', () => {
  it('lays a new Movies library out in a grid, best rated first, grouping by resolution when grouped', () => {
    expect(defaultLibrarySettings('movies')).toMatchObject({
      kind: 'movies',
      view: 'grid',
      sort: 'rating-high',
      groupBy: 'resolution',
    })
    expect(defaultLibrarySettings('shows')).toMatchObject({
      kind: 'shows',
      view: 'grid',
      groupBy: 'resolution',
    })
    expect(defaultLibrarySettings('animeMovies')).toMatchObject({
      view: 'grid',
      groupBy: 'resolution',
    })
    expect(defaultLibrarySettings('other')).toEqual(DEFAULT_LIBRARY_SETTINGS)
  })

  it('opens audio libraries in a grid, saving spots only for audiobooks', () => {
    expect(defaultLibrarySettings('music')).toMatchObject({
      kind: 'music',
      view: 'grid',
      groupBy: 'month',
      saveProgress: false,
    })
    expect(defaultLibrarySettings('audiobooks')).toMatchObject({
      view: 'grid',
      groupBy: 'month',
      saveProgress: true,
    })
  })

  it('counts a play as watched at 95% unless a library says otherwise', () => {
    expect(DEFAULT_LIBRARY_SETTINGS.watchedPercent).toBe(95)
  })

  it('turns a sort by first aired, which only a TV library has, back to the best rated elsewhere', () => {
    const movies: LibrarySettings = { ...defaultLibrarySettings('movies'), sort: 'first-aired-new' }
    expect(coherentSettings(movies).sort).toBe('rating-high')
    const shows: LibrarySettings = { ...defaultLibrarySettings('shows'), sort: 'first-aired-new' }
    expect(coherentSettings(shows).sort).toBe('first-aired-new')
  })

  it('starts every type with settings it can show', () => {
    isLibraryKind.values.forEach((kind) => {
      const settings = defaultLibrarySettings(kind)
      expect(coherentSettings(settings)).toEqual(settings)
    })
  })
})

describe('openingSettings', () => {
  it("opens every library on its type's own sort, ignoring an older saved one", () => {
    isLibraryKind.values.forEach((kind) => {
      const { sort } = defaultLibrarySettings(kind)
      expect(sortsFor(kind)).toContain(sort)
      expect(openingSettings({ ...defaultLibrarySettings(kind), sort: 'added' }).sort).toBe(sort)
    })
  })

  it('opens a matched library best rated first, and the rest on newest releases', () => {
    expect(defaultLibrarySettings('movies').sort).toBe('rating-high')
    expect(defaultLibrarySettings('shows').sort).toBe('rating-high')
    expect(defaultLibrarySettings('other').sort).toBe('year-new')
    expect(defaultLibrarySettings('music').sort).toBe('year-new')
  })

  it("opens a library on its type's own view, whatever it was left on", () => {
    const left: LibrarySettings = { ...defaultLibrarySettings('movies'), view: 'covers' }
    expect(openingSettings(left)).toEqual({ ...left, view: 'grid' })
    expect(openingSettings({ ...defaultLibrarySettings('shows'), view: 'list' }).view).toBe('grid')
    expect(openingSettings({ ...defaultLibrarySettings('music'), view: 'list' }).view).toBe('grid')
  })
})

describe('withLibraryKind', () => {
  it('swaps a view or grouping the new type cannot show for its own, and keeps the rest', () => {
    const movies: LibrarySettings = {
      ...defaultLibrarySettings('movies'),
      view: 'grouped',
      sort: 'added',
    }
    expect(withLibraryKind({ settings: movies, kind: 'other' })).toMatchObject({
      kind: 'other',
      view: 'grouped',
      groupBy: 'resolution',
      sort: 'added',
    })
    expect(withLibraryKind({ settings: movies, kind: 'shows' })).toMatchObject({
      kind: 'shows',
      view: 'grid',
      groupBy: 'resolution',
    })
    const list: LibrarySettings = { ...DEFAULT_LIBRARY_SETTINGS, view: 'list' }
    expect(withLibraryKind({ settings: list, kind: 'movies' })).toMatchObject({
      kind: 'movies',
      view: 'list',
      groupBy: 'resolution',
    })
  })

  it('keeps release sorting and falls back to the best rated for unsupported sorts', () => {
    const movies: LibrarySettings = { ...defaultLibrarySettings('movies'), sort: 'year-new' }
    expect(withLibraryKind({ settings: movies, kind: 'other' }).sort).toBe('year-new')
    const clips: LibrarySettings = { ...DEFAULT_LIBRARY_SETTINGS, sort: 'largest' }
    expect(withLibraryKind({ settings: clips, kind: 'shows' }).sort).toBe('rating-high')
  })

  it('keeps the lock, whatever the type', () => {
    const locked: LibrarySettings = { ...DEFAULT_LIBRARY_SETTINGS, locked: true }
    isLibraryKind.values.forEach((kind) => {
      expect(withLibraryKind({ settings: locked, kind }).locked).toBe(true)
      expect(coherentSettings({ ...defaultLibrarySettings(kind), locked: true }).locked).toBe(true)
    })
  })

  it('never lets a locked library into the hero, whatever the type or what was sent', () => {
    isLibraryKind.values.forEach((kind) => {
      const sent = { ...defaultLibrarySettings(kind), locked: true, inHero: true }
      expect(coherentSettings(sent).inHero).toBe(false)
      expect(coherentSettings({ ...sent, locked: false }).inHero).toBe(true)
    })
  })
})

describe('the rules for each type of library', () => {
  it('holds music and audiobooks as the audio libraries', () => {
    expect(AUDIO_KINDS).toEqual([LIBRARY_KINDS.music, LIBRARY_KINDS.audiobooks])
  })

  it('matches movies and shows libraries, anime, family, documentaries and sporting events included, to movies and shows', () => {
    expect(MATCHED_KINDS).toEqual([
      'movies',
      'shows',
      'animeMovies',
      'animeShows',
      'familyMovies',
      'familyShows',
      'documentaries',
      'sports',
    ])
    expect(isLibraryKind.values.map((kind) => [kind, matchTypeFor(kind)])).toEqual([
      ['movies', 'movie'],
      ['shows', 'show'],
      ['animeMovies', 'movie'],
      ['animeShows', 'show'],
      ['familyMovies', 'movie'],
      ['familyShows', 'show'],
      ['documentaries', 'movie'],
      ['sports', 'movie'],
      ['youtube', null],
      ['other', null],
      ['music', null],
      ['audiobooks', null],
    ])
  })

  it('reads anime, family and documentaries like the movies or shows they are, preferring their own results', () => {
    expect({ ...KIND_RULES.animeMovies, prefer: 'any' }).toEqual(KIND_RULES.movies)
    expect({ ...KIND_RULES.animeShows, prefer: 'any' }).toEqual(KIND_RULES.shows)
    expect({ ...KIND_RULES.familyMovies, prefer: 'any' }).toEqual(KIND_RULES.movies)
    expect({ ...KIND_RULES.familyShows, prefer: 'any' }).toEqual(KIND_RULES.shows)
    expect({ ...KIND_RULES.documentaries, prefer: 'any' }).toEqual(KIND_RULES.movies)
    expect(KIND_RULES.youtube).toEqual(KIND_RULES.other)
  })

  it('reads sporting events as movies, as TMDB lists events like UFC cards', () => {
    expect(KIND_RULES.sports).toEqual(KIND_RULES.movies)
  })

  it('prefers Japanese animation in Anime libraries, family and animation in Family ones, and documentaries in Documentaries', () => {
    expect(isLibraryKind.values.map((kind) => [kind, KIND_RULES[kind].prefer])).toEqual([
      ['movies', 'any'],
      ['shows', 'any'],
      ['animeMovies', 'anime'],
      ['animeShows', 'anime'],
      ['familyMovies', 'family'],
      ['familyShows', 'family'],
      ['documentaries', 'documentary'],
      ['sports', 'any'],
      ['youtube', 'any'],
      ['other', 'any'],
      ['music', 'any'],
      ['audiobooks', 'any'],
    ])
    expect(tiersFor('animeShows')).toBe(TIER_SETS.anime)
    expect(tiersFor('movies')).toBe(TIER_SETS.any)
    expect(firstTierFor('animeMovies')).toEqual({
      genres: [16],
      languages: ['ja'],
      countries: ['JP'],
    })
    expect(firstTierFor('shows')).toEqual({})
  })

  it('lists the shows of a TV, Anime or Family TV shows library, and the files of the rest', () => {
    expect(isLibraryKind.values.filter(listsShows)).toEqual(['shows', 'animeShows', 'familyShows'])
  })

  it('offers every sort to a Movies library', () => {
    expect(sortsFor('movies')).toHaveLength(17)
  })

  it('leaves the per-file sorts out of a TV library, and the score sorts out of an Other one', () => {
    expect(sortsFor('shows')).not.toContain('largest')
    expect(sortsFor('shows')).not.toContain('resolution-low')
    expect(sortsFor('shows')).toContain('year-new')
    expect(sortsFor('shows')).toContain('bitrate-high')
    expect(sortsFor('shows')).toContain('bitrate-low')
    expect(sortsFor('other')).toContain('year-new')
    expect(sortsFor('other')).not.toContain('rating-high')
    expect(sortsFor('other')).toContain('largest')
  })

  it('has no grouped view for a TV library, and no match grouping for any type', () => {
    expect(viewsFor('shows')).toEqual(['grid', 'covers', 'list', 'tiles'])
    expect(viewsFor('other')).toContain('grouped')
    expect(groupingsFor('other')).toEqual(['resolution', 'codec', 'month'])
    expect(groupingsFor('movies')).toEqual(['resolution', 'codec', 'month'])
  })
})

describe('coherentSettings', () => {
  it('groups an Other library by resolution where its settings say match', () => {
    const other: LibrarySettings = {
      ...DEFAULT_LIBRARY_SETTINGS,
      view: 'grouped',
      groupBy: 'match',
    }
    expect(coherentSettings(other)).toMatchObject({ view: 'grouped', groupBy: 'resolution' })
  })

  it('shows a TV library in a grid where its settings say grouped', () => {
    const shows: LibrarySettings = { ...defaultLibrarySettings('shows'), view: 'grouped' }
    expect(coherentSettings(shows).view).toBe('grid')
  })

  it("keeps a TV library's sort by its shows' bitrate, either way", () => {
    const highest: LibrarySettings = { ...defaultLibrarySettings('shows'), sort: 'bitrate-high' }
    expect(coherentSettings(highest).sort).toBe('bitrate-high')
    const lowest: LibrarySettings = { ...defaultLibrarySettings('animeShows'), sort: 'bitrate-low' }
    expect(coherentSettings(lowest).sort).toBe('bitrate-low')
  })

  it('leaves settings the type can show alone', () => {
    const movies: LibrarySettings = {
      ...defaultLibrarySettings('movies'),
      sort: 'rating-high',
      view: 'tiles',
      groupBy: 'codec',
    }
    expect(coherentSettings(movies)).toEqual(movies)
  })
})

describe('matchesAlike', () => {
  it('says only types matched to the same thing, preferring the same results, match alike', () => {
    expect(matchesAlike({ before: 'movies', after: 'movies' })).toBe(true)
    expect(matchesAlike({ before: 'movies', after: 'animeMovies' })).toBe(false)
    expect(matchesAlike({ before: 'movies', after: 'documentaries' })).toBe(false)
    expect(matchesAlike({ before: 'animeMovies', after: 'familyMovies' })).toBe(false)
    expect(matchesAlike({ before: 'animeMovies', after: 'animeShows' })).toBe(false)
    expect(matchesAlike({ before: 'shows', after: 'animeShows' })).toBe(false)
    expect(matchesAlike({ before: 'movies', after: 'other' })).toBe(false)
    expect(matchesAlike({ before: 'movies', after: 'sports' })).toBe(true)
    expect(matchesAlike({ before: 'sports', after: 'other' })).toBe(false)
    expect(matchesAlike({ before: 'youtube', after: 'other' })).toBe(true)
  })
})

describe('libraryIconOf', () => {
  it("wears the icon a library picked, the type's own included, else its type's", () => {
    expect(libraryIconOf({ kind: 'sports', icon: 'octagon' })).toBe('octagon')
    expect(libraryIconOf({ kind: 'movies', icon: 'trophy' })).toBe('trophy')
    expect(libraryIconOf({ kind: 'sports', icon: null })).toBe('trophy')
    expect(libraryIconOf({ kind: 'movies', icon: null })).toBe('film')
  })
})

describe('extensionsFor', () => {
  it('indexes videos in a video library and audio files in an audio one', () => {
    expect(extensionsFor('movies')).toContain('mkv')
    expect(extensionsFor('movies')).not.toContain('flac')
    ;(['music', 'audiobooks'] as const).forEach((kind) => {
      expect(extensionsFor(kind)).toEqual(expect.arrayContaining(['flac', 'mp3', 'm4a', 'm4b']))
      expect(extensionsFor(kind)).not.toContain('mkv')
    })
  })
})

describe('the rules for an audio library', () => {
  it('has no frame, score or match to sort or group by', () => {
    const settings = coherentSettings({
      ...defaultLibrarySettings('music'),
      sort: 'resolution-high',
      groupBy: 'resolution',
    })
    expect(settings.sort).toBe(DEFAULT_LIBRARY_SETTINGS.sort)
    expect(settings.groupBy).toBe('month')
    expect(groupingsFor('music')).toEqual(['codec', 'month'])
    expect(KIND_RULES.music.matcher).toEqual({ by: MATCH_SOURCES.musicBrainz })
  })
})

describe('isMusicLibrary', () => {
  it('is a library listed by album', () => {
    expect(
      isMusicLibrary(library({ settings: { ...library().settings, kind: LIBRARY_KINDS.music } })),
    ).toBeTrue()
    expect(
      isMusicLibrary(library({ settings: { ...library().settings, kind: LIBRARY_KINDS.movies } })),
    ).toBeFalse()
  })
})
