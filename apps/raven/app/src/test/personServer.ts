import {
  CREDIT_JOBS,
  FILMOGRAPHY_DEPARTMENTS,
  FILMOGRAPHY_STATES,
  type FilmographyCredit,
  type FilmographyEntry,
  ITEM_TYPES,
  type PersonDetails,
} from '@raven/core'
import { summaryFor } from '@raven/native/testing'

import { BUSBOYS } from '@/test/itemServer'

type CreditForProps = Pick<FilmographyCredit, 'department' | 'role'> & { isSelf?: boolean }

const creditFor = ({ department, role, isSelf = false }: CreditForProps): FilmographyCredit => ({
  department,
  role,
  episodes: null,
  isSelf,
})

// Busboys, which raven holds: Mark Kimball plays Rudy in it and directs it.
export const BUSBOYS_ENTRY: FilmographyEntry = {
  type: ITEM_TYPES.movie,
  tmdbId: BUSBOYS.tmdbId,
  title: BUSBOYS.title,
  year: 2026,
  released: '2026-03-01',
  poster: '/busboys.jpg',
  credits: [
    creditFor({ department: FILMOGRAPHY_DEPARTMENTS.acting, role: 'Rudy' }),
    creditFor({ department: FILMOGRAPHY_DEPARTMENTS.directing, role: 'Director' }),
  ],
  item: summaryFor({ id: BUSBOYS.id, title: BUSBOYS.title }),
}

// A film still to come that raven does not hold, with no date yet.
export const NIGHT_SHIFT: FilmographyEntry = {
  type: ITEM_TYPES.movie,
  tmdbId: '693134',
  title: 'Night Shift',
  year: null,
  released: null,
  poster: '/night-shift.jpg',
  credits: [creditFor({ department: FILMOGRAPHY_DEPARTMENTS.acting, role: 'Cook' })],
  item: null,
}

// A talk show he sat on as himself, which the filmography hides beside his other work.
export const LATE_SHOW: FilmographyEntry = {
  type: ITEM_TYPES.show,
  tmdbId: '777',
  title: 'The Late Show',
  year: 2020,
  released: '2020-01-01',
  poster: null,
  credits: [creditFor({ department: FILMOGRAPHY_DEPARTMENTS.acting, role: 'Self', isSelf: true })],
  item: null,
}

// Mark Kimball, Busboys' star and director, with his whole filmography in from TMDB.
export const MARK_KIMBALL: PersonDetails = {
  id: 1,
  tmdbId: '5001',
  name: 'Mark Kimball',
  photoVersion: 'k1',
  profile: {
    imdbId: null,
    birthday: '1980-05-02',
    deathday: null,
    placeOfBirth: 'Austin, Texas, USA',
    biography: 'Mark Kimball writes, directs and stars in comedies about work.',
    knownFor: 'Acting',
  },
  filmography: {
    state: FILMOGRAPHY_STATES.ready,
    fetchedAt: '2026-12-01T00:00:00.000Z',
    entries: [NIGHT_SHIFT, BUSBOYS_ENTRY, LATE_SHOW],
  },
  credits: [
    {
      item: summaryFor({ id: BUSBOYS.id, title: BUSBOYS.title }),
      job: CREDIT_JOBS.cast,
      role: 'Rudy',
    },
    {
      item: summaryFor({ id: BUSBOYS.id, title: BUSBOYS.title }),
      job: CREDIT_JOBS.director,
      role: 'Director',
    },
  ],
}
