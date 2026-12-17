export const TRACK_HEART_COPY = {
  add: (title: string) => `Add ${title} to favourites`,
  remove: (title: string) => `Remove ${title} from favourites`,
} as const
