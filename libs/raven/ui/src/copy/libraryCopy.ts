import { RATING_SOURCES, type Rating, type RatingSource, scoreFigure } from '@raven/core'

type ScoreSaidProps = { site: string; score: string; spoken: string }

type RatingSaidProps = ScoreSaidProps & { meaning: string }

// What each ratings source is called.
export const RATING_SOURCE_LABELS = {
  [RATING_SOURCES.tmdb]: 'TMDB',
  [RATING_SOURCES.imdb]: 'IMDb',
  [RATING_SOURCES.letterboxd]: 'Letterboxd',
  [RATING_SOURCES.metacritic]: 'Metacritic',
} as const satisfies Record<RatingSource, string>

// The ratings panel's words on every host: each source's name, the label under its score, the `short` one a card's strip has room for, what the number means and its scale.
export const RATING_PANEL_SHARED_COPY = {
  ratings: 'Ratings',
  sources: {
    [RATING_SOURCES.letterboxd]: {
      site: RATING_SOURCE_LABELS[RATING_SOURCES.letterboxd],
      label: 'Letterboxd',
      short: 'LB',
      meaning: 'Average member rating',
      shown: '/5',
      spoken: ' out of 5',
    },
    [RATING_SOURCES.imdb]: {
      site: RATING_SOURCE_LABELS[RATING_SOURCES.imdb],
      label: 'IMDb',
      short: 'IMDb',
      meaning: 'Average user rating',
      shown: '/10',
      spoken: ' out of 10',
    },
    [RATING_SOURCES.metacritic]: {
      site: RATING_SOURCE_LABELS[RATING_SOURCES.metacritic],
      label: 'Metascore',
      short: 'Meta',
      meaning: 'Weighted critic score',
      shown: '/100',
      spoken: ' out of 100',
    },
    [RATING_SOURCES.tmdb]: {
      site: RATING_SOURCE_LABELS[RATING_SOURCES.tmdb],
      label: 'TMDB',
      short: 'TMDB',
      meaning: 'Average user rating',
      shown: '/10',
      spoken: ' out of 10',
    },
  },
  // One score of a card's strip or chip as it is read out: "Metacritic 72 out of 100".
  scoreSaid: ({ site, score, spoken }: ScoreSaidProps) => `${site} ${score}${spoken}`,
  // One score as it is read out: "Metacritic: 72 out of 100. Weighted critic score."
  itemLabel: ({ site, score, spoken, meaning }: RatingSaidProps) =>
    `${site}: ${score}${spoken}. ${meaning}.`,
} as const

// A rating as a card's strip or chip reads it out: "Metacritic 72 out of 100".
export const ratingSaidOf = (rating: Rating): string => {
  const { site, spoken } = RATING_PANEL_SHARED_COPY.sources[rating.source]
  return RATING_PANEL_SHARED_COPY.scoreSaid({ site, score: scoreFigure(rating), spoken })
}

// The PIN pad's words on every host; the title and hint name where the unlock holds.
export const PIN_PAD_SHARED_COPY = {
  pad: 'PIN pad',
  empty: 'Enter the PIN',
  dot: '●',
  entered: (count: number) => (count === 1 ? '1 digit entered' : `${count} digits entered`),
  backspace: 'Delete the last digit',
  unlock: 'Unlock',
} as const

// What a locked library is marked with on every host.
export const LOCKED_LIBRARY_SHARED_COPY = { locked: 'Locked' } as const

// The server switcher's names on every host.
export const SERVER_SWITCHER_SHARED_COPY = { servers: 'Servers', server: 'Server' } as const

// The Libraries page's Pin toggle, its words for the eye on every host.
export const LIBRARIES_SHARED_COPY = { pin: 'Pin', pinned: 'Pinned' } as const

// A saga's page, where every host says it the same.
export const SAGA_SHARED_COPY = { playAll: 'Play all' } as const

// The favourites page while it loads and when it holds nothing.
export const FAVOURITES_SHARED_COPY = {
  loading: 'Gathering your favourites',
  empty:
    'Nothing is a favourite yet. Mark a title, an album or an artist with its heart and it waits here.',
} as const

// The Continue watching page and shelf.
export const CONTINUE_WATCHING_SHARED_COPY = {
  title: 'Continue watching',
  loading: 'Gathering what you were watching',
  empty: 'Nothing in progress. Start a video and it waits here.',
} as const

// Binge's name and its page's two lists.
export const BINGE_SHARED_COPY = {
  title: 'Binge',
  current: 'Currently Binging',
  history: 'Binged History',
} as const
