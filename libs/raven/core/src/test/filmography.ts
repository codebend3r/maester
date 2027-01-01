import {
  FILMOGRAPHY_DEPARTMENTS,
  type FilmographyCredit,
  type FilmographyEntry,
  ITEM_TYPES,
} from '@/contract'

const { acting, directing, writing } = FILMOGRAPHY_DEPARTMENTS

// A credit, as an actor in no named part unless `overrides` says more.
export const credit = (overrides: Partial<FilmographyCredit> = {}): FilmographyCredit => ({
  department: acting,
  role: null,
  episodes: null,
  isSelf: false,
  ...overrides,
})

// A film from 2012 they acted in, unless `overrides` says more.
export const entry = (overrides: Partial<FilmographyEntry>): FilmographyEntry => ({
  type: ITEM_TYPES.movie,
  tmdbId: String(overrides.title),
  title: 'A film',
  year: 2012,
  released: '2012-10-12',
  poster: null,
  credits: [credit()],
  item: null,
  ...overrides,
})

export const ANIMALS = entry({
  title: 'Animals',
  year: null,
  credits: [credit({ department: directing })],
})
const AIR = entry({
  title: 'Air',
  year: 2023,
  credits: [credit({ role: 'Phil Knight' }), credit({ department: directing, role: 'Director' })],
})
export const TALK_SHOW = entry({
  type: ITEM_TYPES.show,
  title: 'The Late Show',
  year: 2020,
  credits: [credit({ role: 'Self', isSelf: true })],
})
export const GONE_GIRL = entry({
  title: 'Gone Girl',
  year: 2014,
  credits: [credit({ role: 'Nick' })],
})
const GONE_BABY = entry({
  title: 'Gone Baby Gone',
  year: 2010,
  credits: [credit({ department: writing }), credit({ department: directing })],
})
// A career of someone who acts, directs, writes and turns up as himself, newest first.
export const BEN = [ANIMALS, AIR, TALK_SHOW, GONE_GIRL, GONE_BABY]
