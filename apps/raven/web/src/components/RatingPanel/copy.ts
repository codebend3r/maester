import { RATING_PANEL_SHARED_COPY } from '@raven/ui/headless'

type ScoreSaidProps = { site: string; score: string; spoken: string }

export const RATING_PANEL_COPY = {
  ...RATING_PANEL_SHARED_COPY,
  badgeLabel: ({ site, score, spoken }: ScoreSaidProps) => `${site}: ${score}${spoken}`,
  chipEntry: ({ site, score, spoken }: ScoreSaidProps) => `${site} ${score}${spoken}`,
  chipLabel: (spoken: string) => `Ratings: ${spoken}`,
  more: (count: number) => `+${count}`,
} as const
