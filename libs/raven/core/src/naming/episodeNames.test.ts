import { describe, expect, it } from 'bun:test'

import { parseEpisodeName, seasonFolderNumber, splitCountry } from '@/naming/episodeNames'

describe('seasonFolderNumber', () => {
  it('reads season folders and Specials, and nothing else', () => {
    expect(seasonFolderNumber('Season 1')).toBe(1)
    expect(seasonFolderNumber('Season 01')).toBe(1)
    expect(seasonFolderNumber('Specials')).toBe(0)
    expect(seasonFolderNumber('Severance (2022)')).toBeNull()
    expect(seasonFolderNumber('Season One')).toBeNull()
  })
})

describe('splitCountry', () => {
  it("splits Sonarr's country suffix off a name, giving the country as TMDB writes it", () => {
    expect(splitCountry('The Office (UK)')).toEqual({ title: 'The Office', country: 'GB' })
    expect(splitCountry('Euphoria (us)')).toEqual({ title: 'Euphoria', country: 'US' })
    expect(splitCountry('Us')).toEqual({ title: 'Us', country: null })
    expect(splitCountry('Heat (1995)')).toEqual({ title: 'Heat (1995)', country: null })
  })
  it('handles a long run of separators before the suffix', () => {
    const repeats = 20_000
    expect(splitCountry(`Title${'\t'.repeat(repeats)}!`).country).toBeNull()
    expect(splitCountry(`Title${'\t'.repeat(repeats)}(UK)`)).toEqual({
      title: 'Title',
      country: 'GB',
    })
  })
})

describe('parseEpisodeName', () => {
  const episode = (path: string) => {
    const parts = path.split('/')
    return parseEpisodeName({
      fileName: parts.at(-1) ?? '',
      folder: parts.slice(0, -1).join('/'),
    })
  }

  it.each([
    [
      'Severance (2022)/Season 01/Severance - S01E02 - Half Loop WEBDL-2160p.mkv',
      'Severance',
      2022,
      1,
      [2],
      'Half Loop',
    ],
    [
      'Frieren/Season 01/Frieren - (0012) S01E012 - A Real Hero Bluray-1080p.mkv',
      'Frieren',
      null,
      1,
      [12],
      'A Real Hero',
    ],
    ['The Office (US)/Specials/The Office (US) - S00E03.mkv', 'The Office', null, 0, [3], null],
    ['Fargo/Fargo.S02E09E10.1080p.mkv', 'Fargo', 2, 2, [9, 10], null],
    [
      'Fargo/Season 2/Fargo - S02E01-E02 - Waiting for Dutch.mkv',
      'Fargo',
      null,
      2,
      [1, 2],
      'Waiting for Dutch',
    ],
    ['Lost/Season 1/lost.1x02.pilot.part.2.hdtv.mkv', 'Lost', null, 1, [2], 'pilot part 2'],
  ])('reads %s', (path, show, year, season, episodes, title) => {
    const parsed = episode(path)
    expect(parsed.show).toBe(show)
    expect(parsed.year).toBe(typeof year === 'number' && year > 100 ? year : null)
    expect(parsed.season).toBe(season)
    expect(parsed.episodes).toEqual(episodes)
    expect(parsed.title).toBe(title)
  })

  it('reads the show from the file at a library root or in a season folder, then the library', () => {
    expect(episode('Severance - S01E02 - Half Loop.mkv').show).toBe('Severance')
    expect(episode('Season 1/Severance - S01E02.mkv').show).toBe('Severance')
    expect(
      parseEpisodeName({ fileName: 'S01E02.mkv', folder: 'Season 1', fallbackShow: 'Severance' })
        .show,
    ).toBe('Severance')
  })

  it('keeps the show as the file names it, for when the folder is misspelt', () => {
    const parsed = episode('Muderbot/Season 1/Murderbot - S01E01 - FreeCommerce WEBDL-2160p.mkv')
    expect(parsed).toMatchObject({ show: 'Muderbot', showFromFile: 'Murderbot' })
    expect(episode('Severance (2022)/Season 01/Severance - S01E02.mkv').showFromFile).toBeNull()
    expect(episode('Fargo/Fargo.S02E09E10.1080p.mkv').showFromFile).toBeNull()
  })

  it('keeps a word a movie edition would end with in a show name, as shows have no editions', () => {
    expect(
      episode(
        'Australia Remastered/Season 1/Australia Remastered - S01E01 - Kangaroo Tales WEBDL-1080p.mkv',
      ),
    ).toMatchObject({ show: 'Australia Remastered', showFromFile: null })
    expect(episode('Australia Remastered - S01E01 - Kangaroo Tales.mkv').show).toBe(
      'Australia Remastered',
    )
    expect(
      episode('The Ultimate Fighter Final/Season 1/The Ultimate Fighter Final - S01E01.mkv').show,
    ).toBe('The Ultimate Fighter Final')
  })

  it('keeps the show name without its edition words as a fallback', () => {
    expect(
      episode('Dragon Ball Z (Uncut)/Season 1/Dragon Ball Z (Uncut) - S01E01.mkv'),
    ).toMatchObject({ show: 'Dragon Ball Z (Uncut)', showWithoutEdition: 'Dragon Ball Z' })
    expect(
      episode('Australia Remastered/Season 1/Australia Remastered - S01E01.mkv'),
    ).toMatchObject({ show: 'Australia Remastered', showWithoutEdition: 'Australia' })
    expect(
      episode('Severance (2022)/Season 1/Severance - S01E01.mkv').showWithoutEdition,
    ).toBeNull()
  })

  it('drops a country suffix from a show name, as TMDB does not search on it, and keeps the country', () => {
    expect(episode('Euphoria (US)/Season 1/Euphoria (US) - S01E01 - Pilot.mkv')).toMatchObject({
      show: 'Euphoria',
      country: 'US',
    })
    expect(episode('The Office (UK)/Season 1/The Office (UK) - S01E01.mkv')).toMatchObject({
      show: 'The Office',
      country: 'GB',
    })
    expect(episode('Season 1/Shameless (us) - S01E01.mkv')).toMatchObject({
      show: 'Shameless',
      country: 'US',
    })
    expect(episode('Us/Season 1/Us - S01E01.mkv')).toMatchObject({ show: 'Us', country: null })
  })

  it('puts a show article sorted to the end back in front', () => {
    expect(episode('Office, The/Season 1/Office, The - S01E01 - Pilot.mkv')).toMatchObject({
      show: 'The Office',
      season: 1,
      episodes: [1],
    })
  })

  it('takes the season from the folder when the name has no code', () => {
    expect(episode('Show/Season 3/Episode Four.mkv')).toMatchObject({
      season: 3,
      episodes: [],
      title: null,
    })
  })

  it('reads an absolute number and an air date without taking either for a year', () => {
    expect(episode('Frieren/Season 01/Frieren - (2001) S01E01.mkv')).toMatchObject({
      year: null,
      absolute: 2001,
      episodes: [1],
    })
    expect(episode('The Daily/The Daily - 2026.10.09 - Friday.mkv')).toMatchObject({
      airDate: '2026-10-09',
      episodes: [],
    })
  })

  it('never reads a resolution as a 1x02 code', () => {
    expect(episode('Show/Show.1920x1080.S01E03.mkv').episodes).toEqual([3])
  })

  it('takes ids from the show folder', () => {
    expect(
      episode('Severance (2022) {tvdb-371980}/Season 01/Severance - S01E01.mkv').ids.tvdb,
    ).toBe('371980')
  })
})
