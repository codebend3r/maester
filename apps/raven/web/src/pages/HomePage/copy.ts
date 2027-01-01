import { SITE_SEARCH_COPY } from '@/components/SiteSearch/copy'

type PlaceProps = { at: number; count: number }

type AnnouncementProps = { title: string; at: number; count: number }

export const HOME_COPY = {
  emptyShelf: 'Nothing here yet.',
  searchResultsFor: (query: string) => `Search results for ${query}`,
  searching: SITE_SEARCH_COPY.searching,
  // The buttons that scroll the people a search found.
  earlierPeople: 'Earlier people',
  laterPeople: 'Later people',
  noMatches: (query: string) => `Nothing in any library matches "${query}".`,
  // Under a search's results: the movies and shows no library holds.
  notAvailable: SITE_SEARCH_COPY.notAvailable,
  notAvailableHint:
    'No library holds these yet. Open one to request it, or fill your cart and request them together.',
  gatheringHero: 'Gathering the newest titles',
  gatheringLibraries: 'Gathering your libraries',
  bare: 'Nothing to show yet. Pin a library in its settings and its newest videos show here, and whatever you start watching waits at the top.',
  // A member pins nothing: the owner's pins choose everyone's rows.
  bareForMembers:
    'Nothing to show yet. The newest videos of the libraries the owner pins show here, and whatever you start watching waits at the top.',
  continueWatching: 'Continue watching',
  timeLeft: (left: string) => `${left} left`,
  playTitle: (title: string) => `Play ${title}`,
  seeAll: (count: number) => `See all ${count}`,
  // A shelf heading's way into its library on a phone, the phone app's words.
  seeAllShelf: 'See all',
  seeAllLabel: (count: number) => `See all ${count} in Continue watching, on a page of its own`,
  carousel: 'carousel',
  slide: 'slide',
  featured: 'Featured',
  featuredIn: (library: string) => `Featured in ${library}`,
  details: 'Details',
  previous: 'Previous',
  next: 'Next',
  place: ({ at, count }: PlaceProps) => `${at} of ${count}`,
  counter: ({ at, count }: PlaceProps) => `${at} / ${count}`,
  announcement: ({ title, at, count }: AnnouncementProps) => `${title}, ${at} of ${count}`,
} as const
