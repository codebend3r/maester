import { RATING_SOURCE_LABELS } from '@/lib/ratingSources'

type ScoreLabelProps = { source: keyof typeof RATING_SOURCE_LABELS; score: string }

export const SCORE_RING_COPY = {
  label: ({ source, score }: ScoreLabelProps) => `${RATING_SOURCE_LABELS[source]} ${score}`,
} as const
