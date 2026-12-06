import { UPCOMING_SHELVES, type UpcomingShelf } from '@raven/core'

// The words only the web's Requests says; every app's shared words are core's `REQUESTS_COPY`.
export const REQUESTS_WEB_COPY = {
  loadingMore: 'Finding more',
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
  // A shelf page's checkbox, which leaves out the titles someone asked for or a downloader holds.
  hideRequested: 'Hide requested',
  allRequested: 'Everything here is requested already. Clear “Hide requested” to see it.',
  // The line under each shelf's own page's title.
  shelfIntros: {
    [UPCOMING_SHELVES.movies]:
      'Every popular movie out lately or on its way, the most popular first.',
    [UPCOMING_SHELVES.shows]:
      'Every popular TV show out lately or on its way, the most popular first.',
    [UPCOMING_SHELVES.documentaries]:
      'Every popular documentary film and series out lately or on its way, the most popular first.',
    [UPCOMING_SHELVES.anime]:
      'Every popular anime movie and series out lately or on its way, the most popular first.',
  } as const satisfies Record<UpcomingShelf, string>,
} as const
