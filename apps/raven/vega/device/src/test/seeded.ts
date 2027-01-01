import {
  CREDIT_JOBS,
  FILMOGRAPHY_DEPARTMENTS,
  FILMOGRAPHY_STATES,
  HOME_SHELF_TYPES,
  ITEM_TYPES,
  type ItemDetails,
  type LiveStream,
  MEMBER_STATUSES,
  PLAYBACK_MODES,
  RATING_KINDS,
  RATING_SOURCES,
  REQUEST_STATUSES,
  STREAM_PURPOSES,
  type TitleRequest,
  type UpcomingTitle,
} from '@raven/core'
import { mediaItemFor, summaryFor } from '@raven/native/testing'
import { QueryClient } from '@tanstack/react-query'

import { queries } from '@/queries/queries'

// Where an account stands with the server.
export type MemberStatus = (typeof MEMBER_STATUSES)[keyof typeof MEMBER_STATUSES]

const DAY = '2026-12-18'
const AT = `${DAY}T15:00:00.000Z`

const RATINGS = [
  { source: RATING_SOURCES.tmdb, kind: RATING_KINDS.audience, value: 7.6, votes: 240 },
  { source: RATING_SOURCES.metacritic, kind: RATING_KINDS.critic, value: 8.1, votes: null },
]

const SUMMARY = summaryFor({ id: 4, title: 'Harbor', ratings: RATINGS })
const SHOW = summaryFor({ id: 5, title: 'Silo', type: ITEM_TYPES.show })
const MEDIA = mediaItemFor({ id: 7, item: SUMMARY, title: 'Harbor', position: 300 })

export const PERSON_ID = 1

export const FILM: ItemDetails = {
  ...SUMMARY,
  tmdbId: '9104',
  imdbId: null,
  originalTitle: null,
  tagline: 'The tide keeps its own time.',
  summary: 'A film about a harbor.',
  contentRating: 'PG-13',
  released: DAY,
  ended: null,
  runtime: 120,
  studio: null,
  studios: [],
  genres: ['Drama'],
  logoVersion: null,
  favourite: false,
  userRating: 70,
  aiMatch: null,
  credits: [CREDIT_JOBS.director, CREDIT_JOBS.cast].map((job) => ({
    personId: PERSON_ID,
    name: 'Ana Reyes',
    job,
    role: null,
    photoVersion: null,
  })),
  reviews: [],
  versions: [MEDIA],
  children: [],
  libraryPictures: [],
}

const COMING: UpcomingTitle = {
  type: ITEM_TYPES.movie,
  tmdbId: '693134',
  title: 'Dune: Part Three',
  released: DAY,
  poster: '/dune.jpg',
  ratings: RATINGS,
}

const REQUEST: TitleRequest = {
  type: COMING.type,
  tmdbId: COMING.tmdbId,
  title: COMING.title,
  status: REQUEST_STATUSES.searching,
  requestedAt: AT,
  isMine: true,
  isHeld: false,
  libraryItemId: null,
}

const ACCOUNT_ID = '0f8fad5b-d9cb-469f-a165-70867728950e'

// What the server answers each screen, held already, so a screen draws whole at once.
export const seededClient = (status: MemberStatus = MEMBER_STATUSES.approved): QueryClient => {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } })
  const account = { id: ACCOUNT_ID, email: 'owner@example.com', status, isOwner: true }
  client.setQueryData(queries.meQuery.queryKey, account)
  client.setQueryData(queries.membersQuery(ACCOUNT_ID).queryKey, [
    account,
    { ...account, id: ACCOUNT_ID.replace('0f', '1f'), email: 'member@example.com', isOwner: false },
  ])
  client.setQueryData(queries.librariesQuery.queryKey, [])
  client.setQueryData(queries.homeQuery.queryKey, {
    inProgress: [{ media: MEDIA, poster: SUMMARY }],
    shelves: [
      { libraryId: 1, type: HOME_SHELF_TYPES.media, media: [MEDIA] },
      {
        libraryId: 2,
        type: HOME_SHELF_TYPES.shows,
        shows: [
          {
            show: SHOW,
            libraryId: 2,
            episodes: 9,
            watchedEpisodes: 3,
            endedYear: null,
            addedAt: AT,
            latestAired: DAY,
            next: null,
            bitrate: null,
          },
        ],
      },
    ],
  })
  client.setQueryData(queries.itemQuery(FILM.id).queryKey, FILM)
  const streams: LiveStream[] = [
    {
      id: 'stream',
      purpose: STREAM_PURPOSES.play,
      media: MEDIA,
      libraryName: 'Movies',
      mode: PLAYBACK_MODES.direct,
      browser: 'Raven',
      device: 'Fire TV',
      address: '10.0.0.2',
      startedAt: AT,
      lastSeenAt: AT,
      position: 300,
      viewer: 'member@example.com',
      audio: null,
      sendRate: null,
      quality: null,
    },
  ]
  client.setQueryData(queries.liveStreamsQuery.queryKey, streams)
  client.setQueryData(queries.streamingPeopleQuery.queryKey, streams)
  client.setQueryData(queries.upcomingQuery.queryKey, {
    movies: [COMING],
    shows: [],
    documentaries: [],
    anime: [],
  })
  client.setQueryData(queries.requestsQuery.queryKey, {
    requests: [REQUEST],
    budget: { limit: 5, left: 4, nextAt: null, isUnlimited: false },
    kinds: { movie: true, show: true },
  })
  client.setQueryData(queries.personQuery(PERSON_ID).queryKey, {
    id: PERSON_ID,
    tmdbId: '31',
    name: 'Ana Reyes',
    photoVersion: null,
    profile: null,
    filmography: {
      state: FILMOGRAPHY_STATES.ready,
      fetchedAt: AT,
      entries: [
        {
          type: ITEM_TYPES.movie,
          tmdbId: FILM.tmdbId,
          title: FILM.title,
          year: 2026,
          released: DAY,
          poster: null,
          credits: [
            {
              department: FILMOGRAPHY_DEPARTMENTS.directing,
              role: null,
              episodes: null,
              isSelf: false,
            },
          ],
          item: SUMMARY,
        },
      ],
    },
    credits: [],
  })
  return client
}

export const TITLE_ASK = { type: COMING.type, tmdbId: COMING.tmdbId } as const

export const PLAYED = MEDIA
