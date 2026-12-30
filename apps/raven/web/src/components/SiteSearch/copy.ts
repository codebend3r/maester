export const SITE_SEARCH_COPY = {
  searchEveryLibrary: 'Search every library',
  searchUpcoming: 'Search all movies and shows',
  searchingUpcoming: 'Searching all movies and shows',
  suggestions: 'Suggestions',
  seeAll: (query: string) => `See all results for “${query}”`,
  searching: 'Searching every library',
  nothingYet: 'Nothing matches so far',
  // The list's sections from home's scope beside the people it finds: what a library holds, and what none does.
  available: 'Available',
  notAvailable: 'Not available',
  nothingAvailable: 'No title in your libraries matches',
  nothingToRequest: 'Nothing else matches',
  // What ends the row of a title no library holds.
  request: 'Request',
} as const
