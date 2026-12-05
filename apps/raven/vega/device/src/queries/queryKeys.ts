// The keys TanStack Query keeps each server answer under.
export const QUERY_KEYS = {
  home: ['home'],
  libraries: ['libraries'],
  playbackSettings: ['playbackSettings'],
  item: (id: number) => ['item', id],
} as const
