import { PERSON_COPY as SHARED_PERSON_COPY, plural } from '@raven/core'

type TabWithCountProps = { label: string; count: string }

// The person page's words: core's, which every client says alike, and the web's own.
export const PERSON_COPY = {
  ...SHARED_PERSON_COPY,
  noun: 'page',
  // All, then the departments' own words.
  tabs: { all: 'All', ...SHARED_PERSON_COPY.departments },
  titles: (count: number) => plural({ n: count, one: 'title', many: 'titles' }),
  filmography: 'Filmography',
  noMatch: (query: string) => `No titles match "${query}".`,
  less: 'Less',
  more: 'More',
  onTmdb: ' on TMDB',
  movie: 'Movie',
  tv: 'TV',
  titleOnRaven: (title: string) => `${title} on raven`,
  onRaven: 'On raven',
  notOnRaven: 'Not on raven',
  // A title raven does not hold, asked for from its row.
  request: 'Request',
  requesting: 'Requesting',
  requestTitle: (title: string) => `Request ${title}`,
  requestFailed: 'Request failed',
  role: 'Role',
  department: 'Department',
  searchTitles: 'Search titles',
  showSelf: 'Show appearances as themselves',
  credits: 'Credits',
  tabWithCount: ({ label, count }: TabWithCountProps) => `${label}, ${count}`,
} as const
