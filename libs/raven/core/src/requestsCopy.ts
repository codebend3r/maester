import { ITEM_TYPES, type MatchItemType } from '@/contract/items'
import { type RequestBudget } from '@/contract/requests'
import {
  UPCOMING_KINDS,
  UPCOMING_SHELVES,
  type UpcomingKind,
  type UpcomingShelf,
} from '@/contract/upcoming'
import { SHOWN_STATUSES, type ShownStatus } from '@/titleRequests'

/**
 * Requests' pages, every app's tabs: the popular titles out lately or on their way, the caller's
 * requests still pending, those added to a library, and every account's for the owner.
 */
export const REQUESTS_PAGES = {
  discover: 'discover',
  pending: 'pending',
  added: 'added',
  everyone: 'everyone',
} as const

export type RequestsPage = (typeof REQUESTS_PAGES)[keyof typeof REQUESTS_PAGES]

// Whether a title is out: the day it comes out has come, or is still ahead.
export const RELEASE_STATES = { out: 'out', coming: 'coming' } as const

export type ReleaseState = (typeof RELEASE_STATES)[keyof typeof RELEASE_STATES]

type RequestedByOnProps = { who: string; day: string }

// Requests' words, the same on the web, the device app and Vega.
export const REQUESTS_COPY = {
  title: 'Requests',
  intro: 'Popular movies and TV shows, out lately or on their way, the most popular first.',
  loading: 'Finding what is new and coming soon',
  empty: 'Nothing new or announced yet.',
  notFound: 'This title could not be found.',
  // What runs between the parts of a card's line or a title's facts.
  separator: ' · ',
  minutes: (minutes: number) => `${minutes} min`,
  cast: 'Cast',
  // What stands before the day a title comes out, by whether that day has come, and what stands in for a day TMDB does not have.
  release: {
    [RELEASE_STATES.out]: 'Released',
    [RELEASE_STATES.coming]: 'Coming',
    unannounced: 'Date to be announced',
  },
  // What a page's button says aloud: "Show Pending".
  showPage: (name: string) => `Show ${name}`,
  pages: {
    [REQUESTS_PAGES.discover]: 'Discover',
    [REQUESTS_PAGES.pending]: 'Pending',
    [REQUESTS_PAGES.added]: 'Requests Added',
    [REQUESTS_PAGES.everyone]: 'All requests',
  } as const satisfies Record<RequestsPage, string>,
  // Each of Discover's shelves, under its heading.
  shelves: {
    [UPCOMING_SHELVES.movies]: 'New and upcoming movies',
    [UPCOMING_SHELVES.shows]: 'New and upcoming TV shows',
    [UPCOMING_SHELVES.documentaries]: 'New and upcoming documentaries',
    [UPCOMING_SHELVES.anime]: 'New and upcoming anime',
  } as const satisfies Record<UpcomingShelf, string>,
  // A shelf's own page, which its heading on Discover opens: every title on it, more read as the viewer goes down.
  shelfPage: {
    seeAll: 'See all',
    // What a shelf's heading says aloud, as the way to its page.
    open: (shelf: string) => `See all: ${shelf}`,
    intros: {
      [UPCOMING_SHELVES.movies]:
        'Every popular movie out lately or on its way, the most popular first.',
      [UPCOMING_SHELVES.shows]:
        'Every popular TV show out lately or on its way, the most popular first.',
      [UPCOMING_SHELVES.documentaries]:
        'Every popular documentary film and series out lately or on its way, the most popular first.',
      [UPCOMING_SHELVES.anime]:
        'Every popular anime movie and series out lately or on its way, the most popular first.',
    } as const satisfies Record<UpcomingShelf, string>,
    loadingMore: {
      [UPCOMING_SHELVES.movies]: 'Loading more movies',
      [UPCOMING_SHELVES.shows]: 'Loading more TV shows',
      [UPCOMING_SHELVES.documentaries]: 'Loading more documentaries',
      [UPCOMING_SHELVES.anime]: 'Loading more anime',
    } as const satisfies Record<UpcomingShelf, string>,
    // Leaves out the titles someone asked for or a downloader holds.
    hideRequested: 'Hide requested',
    allRequested: 'Everything here is requested already. Turn off “Hide requested” to see it.',
  },
  kinds: {
    [ITEM_TYPES.movie]: 'Movie',
    [ITEM_TYPES.show]: 'TV show',
  } as const satisfies Record<MatchItemType, string>,
  // What a title's own page says it is.
  upcomingKinds: {
    [UPCOMING_KINDS.movie]: 'Movie',
    [UPCOMING_KINDS.show]: 'TV show',
    [UPCOMING_KINDS.documentary]: 'Documentary',
    [UPCOMING_KINDS.animeMovie]: 'Anime movie',
    [UPCOMING_KINDS.animeShow]: 'Anime show',
  } as const satisfies Record<UpcomingKind, string>,
  // The search through every movie and show on TMDB, those a library holds among them.
  search: {
    label: 'Search all movies and shows',
    intro: 'Every movie and TV show, in your libraries or not, out already or still to come.',
    reading: 'Searching all movies and shows',
    failed: 'Could not search: ',
    none: 'Nothing matches so far',
  },
  // The Pending and Added pages: the caller's requests, and the titles the downloaders hold already.
  requests: {
    reading: 'Reading your requests',
    failed: 'Could not read your requests: ',
    requestedOn: (day: string) => `Requested ${day}`,
    inLibrary: 'In the library',
    none: {
      [REQUESTS_PAGES.pending]: 'Nothing is on its way. Open a title in Discover to request it.',
      [REQUESTS_PAGES.added]:
        'Nothing requested has arrived yet. Each title shows here once it has downloaded.',
    },
  },
  // The All requests page: every account's requests, for the owner.
  everyone: {
    reading: 'Reading everyone’s requests',
    failed: 'Could not read everyone’s requests: ',
    none: 'Nothing has been requested yet.',
    thisServer: 'This server',
    // Who a title is down to when its downloader took it on with nobody asking.
    downloaders: {
      [ITEM_TYPES.movie]: 'Radarr',
      [ITEM_TYPES.show]: 'Sonarr',
    } as const satisfies Record<MatchItemType, string>,
  },
  // What each status says: a short label for a card, and a line under it on the title's page.
  statuses: {
    [SHOWN_STATUSES.searching]: {
      label: 'Searching',
      line: 'The server is looking for a copy to download.',
    },
    [SHOWN_STATUSES.notDownloadable]: {
      label: 'Tracked and ready',
      line: 'Nothing could be found to download yet. The server keeps looking and starts once a copy turns up.',
    },
    [SHOWN_STATUSES.awaitingRelease]: {
      label: 'Downloads on release',
      line: 'It is not out yet. The server checks every 3 hours and downloads it once it comes out.',
    },
    [SHOWN_STATUSES.willDownload]: {
      label: 'Will download soon',
      line: 'A copy was found and is waiting its turn to download.',
    },
    [SHOWN_STATUSES.downloading]: {
      label: 'Currently downloading',
      line: 'It is downloading now.',
    },
    [SHOWN_STATUSES.downloaded]: {
      label: 'Download complete, moving to library',
      line: 'It has downloaded and is on its way into the library.',
    },
  } as const satisfies Record<ShownStatus, { label: string; line: string }>,
  // A title's request: its button and the lines under it.
  request: {
    request: 'Request download',
    requesting: 'Requesting',
    requested: 'Requested',
    // What stands in the button's place on a title a library holds: it opens the title there.
    inLibrary: 'Already in library',
    // Who asked for a title, and the day they did; a title only its arr holds has no day.
    requestedByOn: ({ who, day }: RequestedByOnProps) => `Requested by ${who} on ${day}.`,
    requestedBy: (who: string) => `Requested by ${who}.`,
    // Who asked, where the viewer may not know their email.
    you: 'you',
    someone: 'someone',
    // What is left of the day's requests; whoever manages raven has no limit.
    left: ({ left, limit, isUnlimited }: RequestBudget) =>
      isUnlimited ? 'Unlimited requests' : `${left} of ${limit} requests left today`,
    spent: (limit: number) => `You have used all ${limit} of today's requests.`,
    nextAt: (at: string) => `Your next one comes back ${at}.`,
    off: {
      [ITEM_TYPES.movie]: 'Movie requests are off on this server.',
      [ITEM_TYPES.show]: 'TV show requests are off on this server.',
    } as const satisfies Record<MatchItemType, string>,
    explain: 'One request downloads it for everyone, so nobody needs to ask twice.',
    failed: 'The request did not go through.',
  },
} as const
