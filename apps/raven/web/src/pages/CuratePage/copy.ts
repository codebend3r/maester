import { HERO_TYPES } from '@raven/core'

type StatusProps = { count: number; limit: number }

type ShowcaseTitleProps = { title: string; quality: string | null; library: string | null }

export const CURATE_COPY = {
  title: 'Curate',
  intro: "Choose what Home's hero shows, and in what order.",
  searchHeading: 'Add to the hero',
  searchLabel: 'Search for media to showcase',
  searchPlaceholder: 'Search for media to showcase',
  searching: 'Searching every library in the hero',
  searchFailed: 'Could not search: ',
  noMatches: (query: string) => `Nothing the hero can show matches "${query}".`,
  results: (query: string) => `Titles matching ${query}`,
  showcase: 'Showcase',
  showcaseTitle: ({ title, quality, library }: ShowcaseTitleProps) =>
    [
      `Showcase ${title}`,
      ...(quality === null ? [] : [`in ${quality}`]),
      ...(library === null ? [] : [`from ${library}`]),
    ].join(' '),
  inHero: 'In the hero',
  full: 'Hero is full',
  lineupHeading: 'Lineup',
  curatedStatus: ({ count, limit }: StatusProps) => `Curated, ${count} of ${limit}`,
  defaultStatus: ({ count, limit }: StatusProps) => `Newest releases, ${count} of ${limit}`,
  defaultNote:
    'Nothing is curated yet, so Home shows the newest release from each pinned library. Change anything here to make this lineup your own.',
  reset: 'Back to newest releases',
  empty: 'Nothing to show yet. Search above to add a title.',
  reading: 'Reading the lineup',
  readFailed: 'Could not read the lineup: ',
  up: 'Up',
  down: 'Down',
  remove: 'Remove',
  moveUp: (title: string) => `Move ${title} up`,
  moveDown: (title: string) => `Move ${title} down`,
  removeTitle: (title: string) => `Remove ${title} from the hero`,
  previewHeading: 'Preview',
  kinds: {
    [HERO_TYPES.shows]: 'TV show',
    [HERO_TYPES.media]: 'Movie',
    [HERO_TYPES.albums]: 'Album',
  },
} as const
