import { type TitleRequestAsk, requestKeyOf } from '@raven/core'

// The keys TanStack Query keeps each server answer under.
export const QUERY_KEYS = {
  home: ['home'],
  libraries: ['libraries'],
  playbackSettings: ['playbackSettings'],
  item: (id: number) => ['item', id],
  me: ['me'],
  members: ['members'],
  upcoming: ['upcoming'],
  requests: ['requests'],
  everyonesRequests: ['everyonesRequests'],
  upcomingSearch: (query: string) => ['upcomingSearch', query],
  upcomingDetails: (ask: TitleRequestAsk) => ['upcomingDetails', requestKeyOf(ask)],
  requestHolding: (ask: TitleRequestAsk) => ['requestHolding', requestKeyOf(ask)],
} as const
