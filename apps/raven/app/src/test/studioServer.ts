import {
  APP_CLIENT_CALLS,
  ITEM_TYPES,
  MATCH_STATES,
  type MediaItem,
  type ShowEntry,
  type Studio,
  type StudioTitles,
  pathFor,
} from '@raven/core'
import { mediaItemFor, pathWithId, summaryFor } from '@raven/native/testing'

import { FILMS } from '@/test/homeServer'

type FilmForProps = { id: number; title: string }

const filmFor = ({ id, title }: FilmForProps): MediaItem =>
  mediaItemFor({
    id,
    libraryId: FILMS.id,
    title,
    fileName: `${title}.mkv`,
    match: MATCH_STATES.matched,
    item: summaryFor({ id: id + 100, title, year: 2024 }),
  })

export const SLOW_HARBOUR = filmFor({ id: 801, title: 'Slow Harbour' })
export const NIGHT_FERRY = filmFor({ id: 802, title: 'Night Ferry' })
const GRAIN = filmFor({ id: 803, title: 'Grain' })
const COPPER_SKY = filmFor({ id: 804, title: 'Copper Sky' })
const MOTH = filmFor({ id: 805, title: 'Moth' })

// A show with nothing left to watch, so Play something draws one of the films.
export const TIDEWATER: ShowEntry = {
  show: summaryFor({ id: 910, type: ITEM_TYPES.show, title: 'Tidewater', year: 2023 }),
  episodes: 8,
  latestAired: null,
  seasons: 1,
  totalEpisodes: 8,
  libraryId: null,
  watchedEpisodes: 8,
  endedYear: null,
  addedAt: '2026-10-16T00:00:00.000Z',
  bitrate: 4_000_000,
  next: null,
}

// The studio with the most titles, and the only one with a logo.
export const BEACON: Studio = {
  key: 'network-1',
  name: 'Beacon',
  tint: '#7a1020',
  logo: { version: 'b1', aspect: 4 },
  shows: 1,
  movies: 2,
}
export const HARBOUR: Studio = {
  key: 'company-2',
  name: 'Harbour Films',
  tint: null,
  logo: null,
  shows: 0,
  movies: 2,
}
export const LANTERN: Studio = {
  key: 'company-3',
  name: 'Lantern',
  tint: '#103a7a',
  logo: null,
  shows: 0,
  movies: 1,
}

// Every studio, by name as the server sends them; by titles they are in this order too.
export const STUDIOS: Studio[] = [BEACON, HARBOUR, LANTERN]

export const BEACON_TITLES: StudioTitles = {
  studio: BEACON,
  shows: [TIDEWATER],
  movies: [SLOW_HARBOUR, NIGHT_FERRY],
}

// Beacon as the films' library alone has it: no shows.
export const FILMS_BEACON: Studio = { ...BEACON, shows: 0 }

// The studios behind the films' library.
export const FILMS_STUDIOS: Studio[] = [FILMS_BEACON, HARBOUR]

const TITLES: Record<string, StudioTitles> = {
  [BEACON.key]: BEACON_TITLES,
  [HARBOUR.key]: { studio: HARBOUR, shows: [], movies: [GRAIN, COPPER_SKY] },
  [LANTERN.key]: { studio: LANTERN, shows: [], movies: [MOTH] },
}

const { listStudios, getStudio, listLibraryStudios, getLibraryStudio } = APP_CLIENT_CALLS

export type StudioLists = {
  // Every library's studios, and the films' library's own.
  every: Studio[]
  films: Studio[]
}

type StudioAnswerProps = { path: string; lists: StudioLists }

// What the server answers a studio's route with, or undefined for any other path.
export const studioAnswer = ({ path, lists: { every, films } }: StudioAnswerProps): unknown => {
  const answers: Record<string, unknown> = {
    [listStudios.path]: every,
    [pathWithId({ path: listLibraryStudios.path, id: FILMS.id })]: films,
    ...Object.fromEntries(
      every.map(({ key }) => [pathFor({ path: getStudio.path, params: { key } }), TITLES[key]]),
    ),
    ...Object.fromEntries(
      films.map((studio) => [
        pathFor({
          path: getLibraryStudio.path,
          params: { libraryId: FILMS.id, key: studio.key },
        }),
        { studio, shows: [], movies: TITLES[studio.key]?.movies ?? [] },
      ]),
    ),
  }
  return answers[path]
}
