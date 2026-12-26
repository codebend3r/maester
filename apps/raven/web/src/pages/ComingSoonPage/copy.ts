import {
  RELEASE_STATES,
  type ReleaseState,
  REQUESTS_COPY,
  REQUESTS_PAGES,
  type RequestsPage,
} from '@raven/core'

// The words only the web's Requests says; every app's shared words are core's `REQUESTS_COPY`.
export const REQUESTS_WEB_COPY = {
  // The line under the page's title, which says what the chosen tab holds.
  intros: {
    [REQUESTS_PAGES.discover]: REQUESTS_COPY.intro,
    [REQUESTS_PAGES.pending]:
      'Titles you asked for, and those the downloaders already hold, that are still on their way.',
    [REQUESTS_PAGES.added]:
      'Titles you asked for that a library holds now, or that have downloaded.',
    [REQUESTS_PAGES.everyone]:
      'Every request any account made, and every title the downloaders hold, newest first.',
  } as const satisfies Record<RequestsPage, string>,
  // What each word before a day means, over the Pending and Added tabs' posters.
  releaseLegend: {
    [RELEASE_STATES.coming]: 'not out yet',
    [RELEASE_STATES.out]: 'out already',
  } as const satisfies Record<ReleaseState, string>,
  viewOnTmdb: 'View on TMDB',
  // What a title's request control is called aloud.
  requestHeading: 'Request',
  // The info button beside a request's status, whose tooltip says what the status means.
  aboutStatus: 'What this status means',
  // The All requests tab: every account's requests as a table, for whoever manages raven.
  everyone: {
    table: 'Everyone’s requests',
    columns: {
      title: 'Title',
      release: 'Release',
      status: 'Status',
      requestedBy: 'Requested by',
      requested: 'Requested',
    },
  },
  // What the Pending and Added tabs' lists are called aloud.
  lists: {
    pending: 'Requests on their way',
    added: 'Requests that have arrived',
  },
} as const
