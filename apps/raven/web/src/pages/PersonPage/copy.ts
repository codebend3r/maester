import { PERSON_COPY as SHARED_PERSON_COPY, plural } from '@raven/core'

type TabWithCountProps = { label: string; count: string }

// The person page's words: core's, which every client says alike, and the web's own.
export const PERSON_COPY = {
  ...SHARED_PERSON_COPY,
  noun: 'page',
  // All, then the departments' own words.
  tabs: { all: 'All', ...SHARED_PERSON_COPY.departments },
  titles: (count: number) => plural({ n: count, one: 'title', many: 'titles' }),
  films: 'Films',
  noMatch: (query: string) => `No titles match "${query}".`,
  less: 'Less',
  more: 'More',
  onTmdb: ' on TMDB',
  notOnRaven: 'Not on Raven',
  // A title Raven does not hold, asked for from its row.
  request: 'Request',
  requesting: 'Requesting',
  requestTitle: (title: string) => `Request ${title}`,
  requestFailed: 'Request failed',
  sort: 'Sort',
  sorts: {
    newest: 'Newest first',
    oldest: 'Oldest first',
    title: 'Title',
    onRaven: 'On Raven first',
  },
  searchTitles: 'Search titles',
  showSelf: 'Show appearances as themselves',
  credits: 'Credits',
  tabWithCount: ({ label, count }: TabWithCountProps) => `${label}, ${count}`,
} as const
