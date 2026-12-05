import {
  ITEM_TYPES,
  type MatchItemType,
  type RequestBudget,
  SHOWN_STATUSES,
  type ShownStatus,
} from '@raven/core'

// What each status says: a short label for a card, and a line under it on the title's page.
export const REQUEST_STATUS_COPY = {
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
} as const satisfies Record<ShownStatus, { label: string; line: string }>

const TIME_FORMAT = new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
  hour: 'numeric',
  minute: '2-digit',
})

type RequestedByOnProps = { who: string; day: string }

export const REQUEST_COPY = {
  heading: 'Request',
  request: 'Request download',
  requesting: 'Requesting',
  // Who asked for a title, and the day they did; a title only its arr holds has no day.
  requestedByOn: ({ who, day }: RequestedByOnProps) => `Requested by ${who} on ${day}.`,
  requestedBy: (who: string) => `Requested by ${who}.`,
  // Who asked, where the viewer may not know their email.
  you: 'you',
  someone: 'someone',
  // The info button beside a request's status, whose tooltip says what the status means.
  aboutStatus: 'What this status means',
  requested: 'Requested',
  // What the green check on a requested title's poster says to a screen reader.
  requestedMark: 'Requested',
  // What is left of the day's requests; whoever manages raven has no limit.
  left: ({ left, limit, isUnlimited }: RequestBudget) =>
    isUnlimited ? 'Unlimited requests' : `${left} of ${limit} requests left today`,
  spent: (limit: number) => `You have used all ${limit} of today's requests.`,
  nextAt: (at: string) => `Your next one comes back ${TIME_FORMAT.format(new Date(at))}.`,
  off: {
    [ITEM_TYPES.movie]: 'Movie requests are off on this server.',
    [ITEM_TYPES.show]: 'TV show requests are off on this server.',
  } as const satisfies Record<MatchItemType, string>,
  explain: 'One request downloads it for everyone, so nobody needs to ask twice.',
  failed: 'The request did not go through.',
} as const
